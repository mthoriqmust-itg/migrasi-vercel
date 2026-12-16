import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { put } from '@vercel/blob';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';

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
  {
    name: 'buat_grafik',
    description:
      'Membuat grafik dari data transaksi MASA LALU (tren, gabungan, bar, laba, kumulatif, donut, pareto, channel, pembayaran, margin, distribusi, karyawan, perbandingan, heatmap, waterfall, hari, kategori, dashboard). JANGAN gunakan untuk prediksi.',
    input_schema: {
      type: 'object',
      properties: {
        jenis: {
          type: 'string',
          enum: [
            'trend', 'gabungan', 'bar', 'laba', 'kumulatif',
            'donut_pemasukan', 'donut_pengeluaran', 'pareto', 'channel', 'pembayaran',
            'margin', 'distribusi', 'karyawan', 'perbandingan',
            'heatmap', 'heatmap_kategori', 'waterfall', 'hari', 'kategori', 'dashboard',
          ],
          description: 'Jenis grafik yang akan dibuat.',
        },
        days_back: { type: 'integer', description: 'Berapa hari ke belakang.' },
        kategori: { type: 'string', description: 'Filter nama kategori.' },
        channel: { type: 'string', description: 'Filter nama channel.' },
        tipe: { type: 'string', enum: ['semua', 'pemasukan', 'pengeluaran'], description: 'Filter tipe transaksi.' },
      },
      required: ['jenis'],
    },
  },
];

// Helper: bikin nama file yang rapi
function slugify(s: string) {
  return (
    String(s || 'chart')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'chart'
  );
}

// Helper: upload base64 chart ke Vercel Blob, kembalikan URL pendek + markdown siap pakai
async function uploadChartToBlob(
  data: any
): Promise<{ url: string; markdown: string } | null> {
  try {
    const dataUrl: string = data.url || '';

    if (dataUrl.startsWith('http')) {
      return {
        url: dataUrl,
        markdown: data.markdown || `![${data.judul || 'Grafik'}](${dataUrl})`,
      };
    }

    if (!dataUrl.startsWith('data:image/png;base64,')) {
      return null;
    }

    const base64 = dataUrl.replace('data:image/png;base64,', '');
    const buffer = Buffer.from(base64, 'base64');
    const filename = `charts/${Date.now()}-${slugify(data.judul || 'grafik')}.png`;

    const blob = await put(filename, buffer, {
      access: 'public',
      contentType: 'image/png',
      addRandomSuffix: true,
    });

    return {
      url: blob.url,
      markdown: `![${data.judul || 'Grafik'}](${blob.url})`,
    };
  } catch (err: any) {
    console.error('[Blob Upload] Gagal:', err?.message || err);
    return null;
  }
}

// 2. Eksekusi Tool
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
    if (toolName === 'buat_grafik') {
      const res = await axios.get(`${dsApiUrl}/grafik`, {
        params: {
          jenis: args.jenis || 'trend',
          days: args.days_back,
          kategori: args.kategori,
          channel: args.channel,
          tipe: args.tipe || 'semua',
        },
        timeout: 25000,
      });
      const data = res.data;

      if (data?.status !== 'sukses') {
        return JSON.stringify(data);
      }

      const uploaded = await uploadChartToBlob(data);
      if (!uploaded) {
        return JSON.stringify({
          status: 'error',
          pesan: 'Grafik berhasil dibuat tapi gagal di-upload ke storage. Coba lagi sebentar.',
          judul: data.judul,
          periode: data.periode,
          ringkasan_data: data.ringkasan_data,
        });
      }

      return JSON.stringify({
        status: 'sukses',
        jenis: data.jenis,
        judul: data.judul,
        url: uploaded.url,
        markdown: uploaded.markdown,
        periode: data.periode,
        filter: data.filter,
        ringkasan_data: data.ringkasan_data,
      });
    }
    return JSON.stringify({ error: 'Tool tidak dikenal' });
  } catch (error: any) {
    console.error('Tool Error:', error.message);
    return JSON.stringify({ error: 'Gagal mengambil data dari AI Engine.' });
  }
}

// 3. Agent loop versi Claude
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

    if (response.stop_reason === 'tool_use') {
      const toolUses = response.content.filter((b: any) => b.type === 'tool_use');
      console.log(`🤖 [Claude] minta tool: ${toolUses.map((t: any) => t.name).join(', ')}`);

      messages.push({ role: 'assistant', content: response.content });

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

    const text = response.content
      .filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('');

    return text || 'Maaf, aku belum bisa menjawab itu. Coba tanyakan dengan cara lain ya.';
  }

  return 'Maaf, aku butuh terlalu banyak langkah untuk menjawab ini.';
}

// 4. Endpoint POST
export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { sessionId, message, userName } = await request.json();

    const host = request.headers.get('host');
    const protocol = host?.includes('localhost') || host?.includes('127.0.0.1') ? 'http' : 'https';
    const DS_API_URL = process.env.DS_API_URL || `${protocol}://${host}/api/py`;

    await dbPool.query('INSERT INTO chat_messages (session_id, role, content) VALUES (?, "user", ?)', [sessionId, message]);

    const [history]: any = await dbPool.query(
      'SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC',
      [sessionId]
    );

    const JSON_FILE = path.join(os.tmpdir(), 'insights.json');
    let dataBisnis = 'Belum ada data analisis.';
    if (fs.existsSync(JSON_FILE)) {
      const json = JSON.parse(fs.readFileSync(JSON_FILE, 'utf-8'));
      dataBisnis = json.rag_text || 'Data analisis tersedia.';
    }

    const systemPrompt = `Kamu adalah "Asisten Bisnis Dorokdok". Panggil user dengan sebutan: "${userName || 'Bos'}".

DATA BISNIS SAAT INI:
${dataBisnis}

ATURAN PEMAKAIAN TOOL:
- User minta ringkasan keuangan → panggil "get_keuangan_summary"
- User minta produk terlaris → panggil "get_barang_terlaris"
- User minta prediksi/forecast/proyeksi → panggil "prediksi_pendapatan"
- User minta grafik/chart/diagram/donut/pareto dari data MASA LALU → panggil "buat_grafik"

ATURAN MENAMPILKAN GRAFIK (WAJIB DIPATUHI):
- Setelah tool "buat_grafik" mengembalikan hasil dengan status "sukses", KAMU WAJIB MENYALIN 100% PERSIS field "markdown" dari hasil tool ke dalam jawabanmu apa adanya (di baris tersendiri).
- JANGAN mengubah URL di dalam markdown. JANGAN mengarang URL sendiri.
- JANGAN gunakan URL gambar lama dari history chat.
- Kalau tool mengembalikan status "data_kosong" atau "error", jelaskan apa adanya tanpa mengarang gambar.

ATURAN LAIN:
- Pakai HANYA angka dari DATA BISNIS atau hasil tool. Jangan mengarang angka.
- Gunakan bahasa Indonesia yang ramah dan profesional.`;

    const formattedHistory = history.slice(0, -1).map((h: any) => ({
      role: (h.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: h.content,
    }));

    const aiResponse = await runAgent(formattedHistory, message, DS_API_URL, systemPrompt);

    await dbPool.query('INSERT INTO chat_messages (session_id, role, content) VALUES (?, "assistant", ?)', [sessionId, aiResponse]);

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