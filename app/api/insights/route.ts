import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import os from 'os'; // Penting untuk Vercel & Windows

export async function GET() {
  try {
    // Baca file dari folder Temp
    const JSON_FILE = path.join(os.tmpdir(), 'insights.json');
    
    if (!fs.existsSync(JSON_FILE)) {
      return NextResponse.json({ message: 'Insight belum dibuat' }, { status: 404 });
    }
    
    const data = JSON.parse(fs.readFileSync(JSON_FILE, 'utf-8'));
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("Gagal membaca insights.json:", error.message);
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}