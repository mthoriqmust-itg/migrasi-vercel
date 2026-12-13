import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os'; // <-- PENTING UNTUK VERCEL

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
// Default ke gemini-1.5-flash jika env tidak diset
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

// 1. Definisikan Tool yang bisa dipakai AI
const tools: any = [{
    functionDeclarations: [
        {
            name: "get_keuangan_summary",
            description: "Mengambil data ringkasan total pemasukan, total pengeluaran, dan laba bersih secara real-time dari database.",
            parameters: { type: "OBJECT", properties: {} }
        },
        {
            name: "get_barang_terlaris",
            description: "Mengambil data 3 kategori dengan penjualan tertinggi.",
            parameters: { type: "OBJECT", properties: {} }
        },
        {
            name: "prediksi_pendapatan",
            description: "Memprediksi pemasukan, pengeluaran, dan laba N hari ke depan.",
            parameters: { type: "OBJECT", properties: { horizon_hari: { type: "INTEGER", description: "Jumlah hari ke depan." } } }
        }
    ]
}];

// 2. Fungsi Eksekusi Tool
async function executeTool(toolName: string, args: any = {}, dsApiUrl: string) {
    try {
        if (toolName === "get_keuangan_summary") {
            const [income]: any = await dbPool.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'pemasukan'");
            const [expense]: any = await dbPool.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'pengeluaran'");
            return JSON.stringify({ pemasukan: income[0].total || 0, pengeluaran: expense[0].total || 0, laba_bersih: (income[0].total || 0) - (expense[0].total || 0) });
        }
        if (toolName === "get_barang_terlaris") {
            const [rows] = await dbPool.query(`SELECT c.name, SUM(t.amount) as total_pendapatan FROM transactions t JOIN categories c ON t.category_id = c.id WHERE t.type = 'pemasukan' GROUP BY c.id ORDER BY total_pendapatan DESC LIMIT 3`);
            return JSON.stringify(rows);
        }
        if (toolName === "prediksi_pendapatan") {
            // Gunakan dsApiUrl dinamis yang dilempar dari parent function
            const res = await axios.get(`${dsApiUrl}/forecast`, { 
                params: { horizon: args.horizon_hari || 14 },
                timeout: 15000 // Naikkan timeout karena Vercel butuh waktu lebih untuk Python
            });
            return JSON.stringify(res.data);
        }
        return JSON.stringify({ error: 'Tool tidak dikenal' });
    } catch (error: any) {
        console.error("Tool Error:", error.message);
        return JSON.stringify({ error: 'Gagal mengambil data dari AI Engine.' });
    }
}

// 3. Loop Agent (Menjalankan Tool berulang jika perlu)
async function runAgent(model: any, history: any[], message: string, dsApiUrl: string, maxRounds = 3) {
    const contents = history.map((c: any) => ({ role: c.role, parts: [...c.parts] }));
    const last = contents[contents.length - 1];
    if (last && last.role === 'user') last.parts.push({ text: message });
    else contents.push({ role: 'user', parts: [{ text: message }] });

    for (let round = 1; round <= maxRounds; round++) {
        const result = await model.generateContent({ contents });
        const response = result.response;
        const calls = response.functionCalls();

        if (!calls || calls.length === 0) {
            return response.text() || 'Maaf, aku belum bisa menjawab itu. Coba tanyakan dengan cara lain ya.';
        }

        console.log(`🤖 [AI] Meminta tool: ${calls.map((c: any) => c.name).join(', ')}`);
        contents.push({ role: 'model', parts: response.candidates[0].content.parts });

        const responseParts = await Promise.all(calls.map(async (call: any) => {
            const raw = await executeTool(call.name, call.args || {}, dsApiUrl);
            let parsed;
            try { parsed = JSON.parse(raw); } catch (e) { parsed = { result: raw }; }
            return { functionResponse: { name: call.name, response: { result: parsed } } };
        }));
        
        contents.push({ role: 'user', parts: responseParts });
    }
    return 'Maaf, aku butuh terlalu banyak langkah untuk menjawab ini.';
}

// 4. Endpoint Utama
export async function POST(request: Request) {
    const auth = verifyToken(request);
    if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

    try {
        const { sessionId, message, userName } = await request.json();

        // Deteksi Base URL (localhost atau Vercel)
        const host = request.headers.get('host');
        const protocol = host?.includes('localhost') || host?.includes('127.0.0.1') ? 'http' : 'https';
        const DS_API_URL = process.env.DS_API_URL || `${protocol}://${host}/api/py`;

        // Simpan pesan user
        await dbPool.query('INSERT INTO chat_messages (session_id, role, content) VALUES (?, "user", ?)', [sessionId, message]);

        // Ambil history
        const [history]: any = await dbPool.query('SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC', [sessionId]);
        
        // Ambil data bisnis dari folder TEMP (Aman untuk Vercel)
        const JSON_FILE = path.join(os.tmpdir(), 'insights.json');
        let dataBisnis = "Belum ada data analisis.";
        if (fs.existsSync(JSON_FILE)) {
            const json = JSON.parse(fs.readFileSync(JSON_FILE, 'utf-8'));
            dataBisnis = json.rag_text || "Data analisis tersedia.";
        }

        // Setup Gemini
        const model = genAI.getGenerativeModel({ 
            model: GEMINI_MODEL,
            systemInstruction: `Kamu adalah "Asisten Bisnis Dorokdok". Panggil user dengan sebutan: "${userName || 'Bos'}". 
            DATA BISNIS SAAT INI: ${dataBisnis}
            Jika user minta produk terlaris, panggil tool "get_barang_terlaris".
            Gunakan bahasa yang ramah.`,
            tools: tools
        });

        const formattedHistory = history.slice(0, -1).map((h: any) => ({
            role: h.role === 'user' ? 'user' : 'model',
            parts: [{ text: h.content }],
        }));

        // Jalankan Agent
        const aiResponse = await runAgent(model, formattedHistory, message, DS_API_URL);

        // Simpan balasan AI
        await dbPool.query('INSERT INTO chat_messages (session_id, role, content) VALUES (?, "assistant", ?)', [sessionId, aiResponse]);

        // Update judul sesi
        const [sessions]: any = await dbPool.query('SELECT title FROM chat_sessions WHERE id = ?', [sessionId]);
        if (sessions[0]?.title === 'Percakapan Baru') {
            const autoTitle = message.split(' ').slice(0, 5).join(' ') + '...';
            await dbPool.query('UPDATE chat_sessions SET title = ? WHERE id = ?', [autoTitle, sessionId]);
        }

        return NextResponse.json({ response: aiResponse });

    } catch (err: any) {
        console.error("Error Chat AI:", err.message);
        return NextResponse.json({ message: 'Gagal memproses pesan AI', error: err.message }, { status: 500 });
    }
}