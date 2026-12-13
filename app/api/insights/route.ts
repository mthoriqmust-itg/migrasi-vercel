import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET() {
  try {
    const JSON_FILE = path.join(os.tmpdir(), 'insights.json'); // Gunakan os.tmpdir()
    if (!fs.existsSync(JSON_FILE)) {
      return NextResponse.json({ message: 'Insight belum dibuat' }, { status: 404 });
    }
    const data = JSON.parse(fs.readFileSync(JSON_FILE, 'utf-8'));
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}