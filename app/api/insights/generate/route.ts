import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';

// Otomatis mendeteksi host (localhost atau domain Vercel)
const getBaseUrl = (req: Request) => {
  const host = req.headers.get('host');
  // Jika host mengandung localhost atau 127.0.0.1, gunakan http. Selain itu https.
  const protocol = host?.includes('localhost') || host?.includes('127.0.0.1') ? 'http' : 'https';
  return `${protocol}://${host}`;
};

export async function POST(request: Request) {
  // 1. Verifikasi Token
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  // 2. Tentukan URL API Python secara Dinamis
  const baseUrl = getBaseUrl(request);
  const DS_API_URL = process.env.DS_API_URL || `${baseUrl}/api/py`;

  try {
    // 3. Ambil data dari database
    const [rows]: any = await dbPool.query(`
      SELECT t.date, t.type, t.amount, t.sales_channel, t.payment_method, 
             c.name as category_name, u.name as user_name, u.role 
      FROM transactions t 
      LEFT JOIN categories c ON t.category_id = c.id 
      LEFT JOIN users u ON t.user_id = u.id
    `);
    
    if (!rows || rows.length === 0) {
      return NextResponse.json({ message: 'Database transaksi masih kosong.' }, { status: 400 });
    }

    // 4. Tulis data ke transactions.csv di folder Temp (Aman untuk Vercel & Windows)
    const CSV_FILE = path.join(os.tmpdir(), 'transactions.csv');
    const header = 'date,type,amount,sales_channel,payment_method,category_name,user_name,role';
    const body = rows.map((t: any) => {
        const date = new Date(t.date).toISOString().split('T')[0];
        // Pastikan tidak ada karakter koma di dalam string agar CSV tidak rusak
        const clean = (str: any) => String(str || 'NULL').replace(/,/g, ' ');
        return `${date},${t.type || ''},${Number(t.amount) || 0},${clean(t.sales_channel)},${clean(t.payment_method)},${clean(t.category_name)},${clean(t.user_name)},${clean(t.role)}`;
    });
    fs.writeFileSync(CSV_FILE, [header, ...body].join('\n'), 'utf-8');

    // 5. Panggil server Python (FastAPI)
    console.log("⏳ Meminta FastAPI memproses data...");
    const response = await axios.get(`${DS_API_URL}/insights`, {
        timeout: 30000 // Beri waktu 30 detik sebelum timeout (antisipasi Vercel lambat)
    });
    
    // 6. Simpan hasil dari Python ke insights.json di folder Temp
    const JSON_FILE = path.join(os.tmpdir(), 'insights.json');
    fs.writeFileSync(JSON_FILE, JSON.stringify(response.data, null, 2), 'utf-8');
    
    return NextResponse.json({ message: 'OK', data: response.data });

  } catch (err: any) {
    console.error("❌ Gagal memanggil FastAPI:", err.message);
    
    // Pesan error yang lebih ramah jika Vercel Timeout
    if (err.code === 'ECONNABORTED') {
        return NextResponse.json({ message: 'Proses AI memakan waktu terlalu lama (Timeout Vercel).', error: err.message }, { status: 504 });
    }
    
    return NextResponse.json({ message: 'Gagal dari AI Engine', error: err.message }, { status: 500 });
  }
}