import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import bcrypt from 'bcryptjs';

export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    const [rows] = await dbPool.query('SELECT id, name, email, role, is_active FROM users');
    return NextResponse.json(rows);
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}

export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    const { name, email, password, role } = await request.json();
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    await dbPool.query(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email, hashedPassword, role || 'karyawan']
    );
    return NextResponse.json({ message: 'Karyawan berhasil ditambahkan' }, { status: 201 });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}