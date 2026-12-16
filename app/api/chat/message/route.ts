import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';

// 1. Tools definition (format Anthropic: pakai input_schema, bukan parameters)
const tools: Anthropic.Tool[] = [
  {
    name: 'get_keuangan_summary',
    description: 'Mengambil data ringkasan total pemasukan, total pengeluaran, dan laba bersih secara real-time dari database.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_barang_terlaris',
    description: 'Mengambil data 3 kategori dengan penjualan tertinggi.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'prediksi_pendapatan',
    description: 'Memprediksi pemasukan, pengeluaran, dan laba N hari ke depan.',
    input_schema: {
      type: 'object',
      properties: {
        horizon_hari: { type: 'integer', description: 'Jumlah hari ke depan.' },
      },
    },
  },
];

// 2. Eksekusi Tool (isi sama persis dengan versi Gemini)
async function executeTool(toolName: string, args: any = {}, dsApiUrl: string): Promise<string> {
  try {
    if (toolName === 'get_keuangan_summary') {
      const [income]: any = await dbPool.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'pemasukan'");
      const [expense]: any = await dbPool.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'pengeluaran'");
      return JSON.stringify({
        pemasukan: income[0].total || 0,
        pengeluaran: expense[0].total || 0,
        laba_bersih: (income[0].total || 0) - (expense[0].total || 0),
      });
    }
    if (toolName === 'get_barang_terlaris') {
      const [rows] = await dbPool.query(
        `SELECT c.name, SUM(t.amount) as total_pendapatan
         FROM transactions t
         JOIN categories c ON t.category_id = c.id
         WHERE t.type = 'pemasukan'
         GROUP BY c.id
         ORDER BY total_pendapatan DESC
         LIMIT 3`
      );
      return JSON.stringify(rows);
    }
    if (toolName === 'prediksi_pendapatan') {
      const res = await axios.get(`${dsApiUrl}/forecast`, {
        params: { horizon: args.horizon_hari || 14 },
        timeout: 15000,
      });
      return JSON.stringify(res.data);
    }
    return JSON.stringify({ error: 'Tool tidak dikenal' });
  } catch (error: any) {
    console.error('Tool Error:', error.message);
    return JSON.stringify({ error: 'Gagal mengambil data dari AI Engine.' });
  }
}

// 3. Agent loop versi Claude (stop_reason: 'tool_use' vs 'end_turn')
async function runAgent(
  history: { role: 'user' | 'assistant'; content: string }[],
  message: string,
  dsApiUrl: string,
  systemPrompt: string,
  maxRounds = 3
): Promise<string> {
  const messages: Anthropic.MessageParam[] = [];

  for (const h of history) {
    messages.push({ role: h.role, content: h.content });
  }
  messages.push({ role: 'user', content: message });

  for (let round = 1; round <= maxRounds; round++) {
    const response = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 4096,
      system: systemPrompt,
      tools,
      messages,
    });

    console.log(`🤖 [Claude] round=${round} stop_reason=${response.stop_reason}`);

    // Kalau Claude minta pakai tool
    if (response.stop_reason === 'tool_use') {
      const toolUses = response.content.filter((b: any) => b.type === 'tool_use');
      console.log(`🤖 [Claude] minta tool: ${toolUses.map((t: any) => t.name).join(', ')}`);

      // Wajib: push balasan assistant dulu (berisi block tool_use)
      messages.push({ role: 'assistant', content: response.content });

      // Eksekusi semua tool, kumpulkan tool_result (satu user message, banyak block)
      const toolResults: Anthropic.ToolResultBlockParam[] = [];
      for (const tu of toolUses as any[]) {
        const raw = await executeTool(tu.name, (tu.input as any) || {}, dsApiUrl);
        let parsed: any;
        try { parsed = JSON.parse(raw); } catch { parsed = { result: raw }; }
        toolResults.push({
          type: 'tool_result',
          tool_use_id: tu.id,
          content: JSON.stringify(parsed),
        });
      }

      messages.push({ role: 'user', content: toolResults });
      continue;
    }

    // end_turn / max_tokens → ambil teks
    const text = response.content
      .filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('');

    return text || 'Maaf, aku belum bisa menjawab itu. Coba tanyakan dengan cara lain ya.';
  }

  return 'Maaf, aku butuh terlalu banyak langkah untuk menjawab ini.';
}

// 4. Endpoint POST (hampir sama, cuma ganti cara manggil agent)
export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { sessionId, message, userName } = await request.json();

    const host = request.headers.get('host');
    const protocol = host?.includes('localhost') || host?.includes('127.0.0.1') ? 'http' : 'https';
    const DS_API_URL = process.env.DS_API_URL || `${protocol}://${host}/api/py`;

    // Simpan pesan user
    await dbPool.query('INSERT INTO chat_messages (session_id, role, content) VALUES (?, "user", ?)', [sessionId, message]);

    // Ambil history
    const [history]: any = await dbPool.query(
      'SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC',
      [sessionId]
    );

    // Ambil data bisnis dari TEMP (aman Vercel)
    const JSON_FILE = path.join(os.tmpdir(), 'insights.json');
    let dataBisnis = 'Belum ada data analisis.';
    if (fs.existsSync(JSON_FILE)) {
      const json = JSON.parse(fs.readFileSync(JSON_FILE, 'utf-8'));
      dataBisnis = json.rag_text || 'Data analisis tersedia.';
    }

    const systemPrompt = `Kamu adalah "Asisten Bisnis Dorokdok". Panggil user dengan sebutan: "${userName || 'Bos'}".

DATA BISNIS SAAT INI:
${dataBisnis}

Aturan pemakaian tool:
- User minta ringkasan keuangan → panggil "get_keuangan_summary"
- User minta produk terlaris → panggil "get_barang_terlaris"
- User minta prediksi pendapatan → panggil "prediksi_pendapatan"

Gunakan bahasa Indonesia yang ramah dan profesional.`;

    // History exclude pesan user terakhir (karena runAgent akan append message)
    const formattedHistory = history.slice(0, -1).map((h: any) => ({
      role: (h.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: h.content,
    }));

    const aiResponse = await runAgent(formattedHistory, message, DS_API_URL, systemPrompt);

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
    console.error('Error Chat AI:', err.message);
    return NextResponse.json({ message: 'Gagal memproses pesan AI', error: err.message }, { status: 500 });
  }
}