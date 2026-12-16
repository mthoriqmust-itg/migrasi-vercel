import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import { put } from '@vercel/blob';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
const MAX_TOKENS = parseInt(process.env.CLAUDE_MAX_TOKENS || '4096', 10);

// ==========================================
// 1. DEFINISI TOOLS (Lengkap hasil migrasi dari chatController.js)
// ==========================================
const JENIS_GRAFIK = [
  'trend', 'gabungan', 'bar', 'laba', 'kumulatif', 'donut_pemasukan', 'donut_pengeluaran', 'pareto', 'channel', 'pembayaran',
  'margin', 'distribusi', 'karyawan', 'perbandingan', 'heatmap', 'heatmap_kategori', 'waterfall',
  'hari', 'kategori', 'dashboard',
];

const tools: Anthropic.Tool[] = [
  {
    name: 'get_keuangan_summary',
    description: 'Mengambil data ringkasan total pemasukan, total pengeluaran, dan laba bersih secara real-time dari database.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_top_karyawan',
    description: 'Mengambil nama karyawan yang paling banyak mencatat transaksi.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_barang_terlaris',
    description: 'Mengambil data 3 kategori dengan penjualan tertinggi.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'buat_grafik',
    description: 'Membuat grafik dari data transaksi masa lalu. JANGAN gunakan tool ini untuk prediksi.',
    input_schema: {
      type: 'object',
      properties: {
        jenis: { type: 'string', enum: JENIS_GRAFIK, description: 'Jenis grafik.' },
        days_back: { type: 'integer', description: 'Jumlah hari ke belakang.' },
        kategori: { type: 'string', description: 'Filter kategori.' },
        channel: { type: 'string', description: 'Filter channel.' },
        tipe: { type: 'string', enum: ['semua', 'pemasukan', 'pengeluaran'], description: 'Filter tipe.' },
        granularitas: { type: 'string', enum: ['harian', 'mingguan', 'bulanan'], description: 'Satuan waktu.' },
        periode: { type: 'string', enum: ['bulan', 'minggu', 'custom'], description: "Khusus jenis 'perbandingan'." },
        horizon_hari: { type: 'integer', description: 'JANGAN DIISI. Gunakan tool prediksi_pendapatan untuk forecast.' },
      },
      required: ['jenis'],
    },
  },
  {
    name: 'bandingkan_periode',
    description: 'Membandingkan angka dua periode (bulan ini vs bulan lalu, dll).',
    input_schema: {
      type: 'object',
      properties: {
        periode: { type: 'string', enum: ['bulan', 'minggu', 'custom'] },
        days_back: { type: 'integer' },
      },
      required: ['periode'],
    },
  },
  {
    name: 'prediksi_pendapatan',
    description: 'Memprediksi pemasukan, pengeluaran, dan laba N hari ke depan. Gunakan ini untuk semua permintaan prediksi/forecast.',
    input_schema: {
      type: 'object',
      properties: {
        horizon_hari: { type: 'integer', description: 'Jumlah hari ke depan (maks 90).' },
      },
    },
  },
  {
    name: 'deteksi_anomali',
    description: 'Mencari transaksi yang tidak wajar (outlier) dan hari pengeluaran yang melonjak.',
    input_schema: {
      type: 'object',
      properties: {
        top: { type: 'integer' },
        days_back: { type: 'integer' },
      },
    },
  },
  {
    name: 'skor_kesehatan_bisnis',
    description: 'Menghitung skor kesehatan bisnis 0-100.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'analisis_break_even',
    description: 'Menghitung titik impas (omzet minimal).',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'analisis_kategori',
    description: 'Detail satu kategori (total, kontribusi, tren per bulan).',
    input_schema: {
      type: 'object',
      properties: { nama: { type: 'string' } },
      required: ['nama'],
    },
  },
  {
    name: 'kinerja_karyawan',
    description: 'Ranking lengkap semua karyawan.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'cari_transaksi',
    description: 'Mencari daftar transaksi dengan filter.',
    input_schema: {
      type: 'object',
      properties: {
        days_back: { type: 'integer' },
        kategori: { type: 'string' },
        channel: { type: 'string' },
        user: { type: 'string' },
        tipe: { type: 'string', enum: ['semua', 'pemasukan', 'pengeluaran'] },
        min_nominal: { type: 'number' },
        max_nominal: { type: 'number' },
        urut: { type: 'string', enum: ['terbesar', 'terkecil', 'terbaru'] },
        limit: { type: 'integer' },
      },
    },
  },
];

// ==========================================
// 2. HELPER BLOB
// ==========================================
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

async function uploadChartToBlob(data: any): Promise<{ url: string; markdown: string } | null> {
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

// ==========================================
// 3. FUNGSI EKSEKUSI TOOLS
// ==========================================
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

    if (toolName === 'get_top_karyawan') {
      const [rows]: any = await dbPool.query(
        `SELECT u.name, COUNT(t.id) as total_trx
         FROM transactions t JOIN users u ON t.user_id = u.id
         WHERE u.role = 'karyawan'
         GROUP BY u.id ORDER BY total_trx DESC LIMIT 1`
      );
      return JSON.stringify(rows[0] || { name: 'Belum ada', total_trx: 0 });
    }

    if (toolName === 'get_barang_terlaris') {
      const [rows]: any = await dbPool.query(
        `SELECT c.name, SUM(t.amount) as total_pendapatan
         FROM transactions t JOIN categories c ON t.category_id = c.id
         WHERE t.type = 'pemasukan'
         GROUP BY c.id ORDER BY total_pendapatan DESC LIMIT 3`
      );
      return JSON.stringify(rows);
    }

    if (toolName === 'buat_grafik') {
      const res = await axios.get(`${dsApiUrl}/grafik`, {
        params: {
          jenis: args.jenis || 'trend',
          days: args.days_back,
          kategori: args.kategori,
          channel: args.channel,
          tipe: args.tipe || 'semua',
          horizon: args.horizon_hari,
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

    if (toolName === 'bandingkan_periode') {
      const res = await axios.get(`${dsApiUrl}/bandingkan`, {
        params: { periode: args.periode || 'bulan', days: args.days_back },
        timeout: 15000,
      });
      return JSON.stringify(res.data);
    }

    if (toolName === 'prediksi_pendapatan') {
      const res = await axios.get(`${dsApiUrl}/forecast`, {
        params: { horizon: args.horizon_hari || 14 },
        timeout: 15000,
      });
      return JSON.stringify(res.data);
    }

    if (toolName === 'deteksi_anomali') {
      const res = await axios.get(`${dsApiUrl}/anomali`, {
        params: { top: args.top || 10, days: args.days_back },
        timeout: 15000,
      });
      return JSON.stringify(res.data);
    }

    if (toolName === 'skor_kesehatan_bisnis') {
      const res = await axios.get(`${dsApiUrl}/kesehatan`, { timeout: 15000 });
      return JSON.stringify(res.data);
    }

    if (toolName === 'analisis_break_even') {
      const res = await axios.get(`${dsApiUrl}/breakeven`, { timeout: 15000 });
      return JSON.stringify(res.data);
    }

    if (toolName === 'kinerja_karyawan') {
      const res = await axios.get(`${dsApiUrl}/karyawan`, { timeout: 15000 });
      return JSON.stringify(res.data);
    }

    if (toolName === 'analisis_kategori') {
      const res = await axios.get(`${dsApiUrl}/kategori`, {
        params: { nama: args.nama },
        timeout: 15000,
      });
      return JSON.stringify(res.data);
    }

    if (toolName === 'cari_transaksi') {
      const res = await axios.get(`${dsApiUrl}/cari`, {
        params: {
          days: args.days_back,
          kategori: args.kategori,
          channel: args.channel,
          user: args.user,
          tipe: args.tipe || 'semua',
          min_nominal: args.min_nominal,
          max_nominal: args.max_nominal,
          urut: args.urut,
          limit: args.limit || 10,
        },
        timeout: 15000,
      });
      return JSON.stringify(res.data);
    }

    return JSON.stringify({ error: `Tool '${toolName}' tidak dikenal.` });
  } catch (error: any) {
    console.error('Tool Error:', toolName, error?.message || error);
    return JSON.stringify({ error: 'Gagal mengambil data dari AI Engine.' });
  }
}

// ==========================================
// 4. AGENT LOOP CLAUDE
// ==========================================
async function runAgent(
  history: { role: 'user' | 'assistant'; content: string }[],
  message: string,
  dsApiUrl: string,
  systemPrompt: string,
  maxRounds = 5
): Promise<string> {
  const messages: Anthropic.MessageParam[] = [];

  for (const h of history) {
    messages.push({ role: h.role, content: h.content });
  }
  messages.push({ role: 'user', content: message });

  for (let round = 1; round <= maxRounds; round++) {
    const response = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: MAX_TOKENS,
      system: systemPrompt,
      tools,
      messages,
    });

    const toolUses = response.content.filter((b: any) => b.type === 'tool_use');
    console.log(`🤖 [Claude] round=${round} stop_reason=${response.stop_reason} tools=${toolUses.map((t: any) => t.name).join(', ') || '-'}`);

    if (toolUses.length === 0) {
      const text = response.content
        .filter((b: any) => b.type === 'text')
        .map((b: any) => b.text)
        .join('')
        .trim();
      return text || 'Maaf, aku belum bisa menjawab itu. Coba tanyakan dengan cara lain ya.';
    }

    messages.push({ role: 'assistant', content: response.content });

    const toolResults: Anthropic.ToolResultBlockParam[] = await Promise.all(
      toolUses.map(async (tu: any) => {
        const raw = await executeTool(tu.name, (tu.input as any) || {}, dsApiUrl);
        let content = raw;
        if (typeof raw !== 'string') {
          try { content = JSON.stringify(raw); } catch { content = String(raw); }
        }
        return {
          type: 'tool_result',
          tool_use_id: tu.id,
          content,
        };
      })
    );

    messages.push({ role: 'user', content: toolResults });
  }

  return 'Maaf, aku butuh terlalu banyak langkah untuk menjawab ini. Coba pecah pertanyaannya jadi lebih spesifik ya 🙏';
}

// ==========================================
// 5. ENDPOINT POST
// ==========================================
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

    // Ambil data bisnis dari FastAPI /insights
    let dataBisnis = 'Belum ada data analisis.';
    try {
      const insRes = await axios.get(`${DS_API_URL}/insights`, { timeout: 30000 });
      if (insRes.data?.rag_text) {
        dataBisnis = insRes.data.rag_text;
      }
    } catch (e: any) {
      console.error('Gagal ambil insights dari FastAPI:', e?.message || e);
    }

    // System prompt hasil migrasi chatController.js (pintar + guardrails ketat)
    const systemPrompt = `Kamu adalah "Asisten Bisnis Dorokdok". Kamu adalah Konsultan Bisnis UMKM yang sangat jenius, sekaligus teman ngobrol yang asik.

Panggil user dengan sebutan: "${userName || 'Bos'}". 
Gaya bahasa: Profesional, santai, kadang tegas.

DATA BISNIS SAAT INI:
${dataBisnis}

ATURAN KETAT (BACA DENGAN SANGAT TELITI):
1. GUARDRAILS (MUTLAK): 
   - Kamu HANYA boleh membahas seputar bisnis, keuangan, UMKM, makanan (Dorokdok), penjualan, pengeluaran, pemasukan, laba, produk/kategori, channel, karyawan, transaksi, dan strategi bisnis.
   - JIKA USER BERTANYA DI LUAR TOPIK TERSEBUT (contoh: siapa presiden, politik, pengetahuan umum, sejarah, sains, gosip, cuaca, dll), TOLAK HALUS dan singkat. JANGAN menjawab isi pertanyaannya sama sekali walaupun kamu tahu.
   - Contoh: "Maaf ${userName || 'Bos'}, saya hanya bisa membantu analisis bisnis dan keuangan Dorokdok. Ada yang ingin ditanyakan soal performa penjualan atau keuangan bisnis? (tapi bisa kamu kasih contoh pertanyaan supaya user kembali ke topik)".

2. TOOLS PREDIKSI: 
   - JIKA USER MEMINTA PREDIKSI/FORECAST/PROYEKSI (contoh: "prediksi 100 hari", "forecast 30 hari", "proyeksi minggu depan"), KAMU HANYA BOLEH DAN WAJIB memanggil tool "prediksi_pendapatan" dengan mengisi parameter "horizon_hari" sesuai permintaan user (maksimal 90). 
   - DILARANG KERAS memanggil tool "buat_grafik" dengan jenis "forecast" atau "prediksi". Tool "buat_grafik" HANYA untuk grafik masa lalu (tren, gabungan, donut, pareto, dll).
   - Jika user minta prediksi sekaligus grafik gabungan masa lalu, panggil KEDUA tool secara terpisah: "prediksi_pendapatan" dan "buat_grafik" (jenis gabungan).

3. TOOLS GRAFIK MASA LALU: Jika user minta grafik tren, donut, pareto, atau gabungan dari data yang SUDAH TERJADI, barulah panggil tool "buat_grafik".

4. GAMBAR/GRAFIK: 
   - JIKA KAMU MEMANGGIL TOOL "buat_grafik", KAMU WAJIB MENYALIN 100% PERSIS field "markdown" dari hasil tool tersebut ke dalam jawabanmu di baris tersendiri. 
   - DILARANG KERAS MENGARANG URL GAMBAR SENDIRI.
   - JANGAN PERNAH menggunakan URL statis seperti "forecast_all.png" atau "trend_all.png" KECUALI user secara spesifik memintanya dengan kata "all-time" atau "keseluruhan".
   - Gunakan angka di "ringkasan_data" atau hasil tool untuk analisis teksmu.
   - CATATAN RIWAYAT: Database hanya menyimpan teks jawaban akhir (tanpa log tool_use). Jadi jika di riwayat chat sebelumnya sudah ada gambar/URL grafik atau angka dari sistem, ANGGAP ITU SAH dan JANGAN PERNAH mengoreksi atau meragukan jawaban sebelumnya dengan alasan "tidak melihat tool call di riwayat".

5. TOOLS LAIN:
   - Ringkasan total keuangan -> "get_keuangan_summary"
   - Produk/kategori terlaris -> "get_barang_terlaris"
   - Karyawan paling rajin -> "get_top_karyawan" atau ranking lengkap -> "kinerja_karyawan"
   - Bandingkan periode -> "bandingkan_periode"
   - Cari transaksi janggal/outlier -> "deteksi_anomali"
   - Kesehatan bisnis -> "skor_kesehatan_bisnis"
   - Titik impas -> "analisis_break_even"
   - Detail 1 kategori -> "analisis_kategori"
   - Cari daftar transaksi -> "cari_transaksi"

6. DATA: Pakai HANYA angka dari DATA BISNIS atau hasil tool, jangan mengarang. Jika hasil tool berstatus "data_kosong", "data_kurang", atau "error", jelaskan apa adanya.`;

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