import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os'; // Penting untuk Vercel & Windows

const DS_API_URL = process.env.DS_API_URL || 'http://localhost:8000/api/py';

export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    // 1. Ambil data dari database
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

    // 2. Tulis data ke transactions.csv di folder Temp (Aman untuk Vercel)
    const CSV_FILE = path.join(os.tmpdir(), 'transactions.csv');
    const header = 'date,type,amount,sales_channel,payment_method,category_name,user_name,role';
    const body = rows.map((t: any) => {
        const date = new Date(t.date).toISOString().split('T')[0];
        return `${date},${t.type || ''},${Number(t.amount) || 0},${t.sales_channel || 'NULL'},${t.payment_method || 'NULL'},${t.category_name || 'NULL'},${t.user_name || 'NULL'},${t.role || 'NULL'}`;
    });
    fs.writeFileSync(CSV_FILE, [header, ...body].join('\n'), 'utf-8');

    // 3. Panggil server Python (FastAPI)
    console.log("⏳ Meminta FastAPI memproses data...");
    const response = await axios.get(`${DS_API_URL}/insights`);
    
    // 4. Simpan hasil dari Python ke insights.json di folder Temp
    const JSON_FILE = path.join(os.tmpdir(), 'insights.json');
    fs.writeFileSync(JSON_FILE, JSON.stringify(response.data, null, 2), 'utf-8');
    
    return NextResponse.json({ message: 'OK', data: response.data });
  } catch (err: any) {
    console.error("❌ Gagal memanggil FastAPI:", err.message);
    return NextResponse.json({ message: 'Gagal dari AI Engine', error: err.message }, { status: 500 });
  }
}