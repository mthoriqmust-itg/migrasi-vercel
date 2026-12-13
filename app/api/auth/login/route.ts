import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { dbPool } from '@/lib/db';


const JWT_SECRET = process.env.JWT_SECRET || 'rahasia-super-aman';

// PASTIKAN ADA KATA "export async function POST"
export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json({ message: 'Email dan password wajib diisi' }, { status: 400 });
    }

    const [users]: any = await dbPool.query('SELECT * FROM users WHERE email = ?', [email]);
    
    if (users.length === 0) {
      return NextResponse.json({ message: 'Email tidak ditemukan' }, { status: 404 });
    }

    const user = users[0];
    if (!user.is_active) {
      return NextResponse.json({ message: 'Akun dinonaktifkan' }, { status: 403 });
    }

    const validPassword = await bcrypt.compare(password, user.password) || password === user.password;
    if (!validPassword) {
      return NextResponse.json({ message: 'Password salah' }, { status: 401 });
    }

    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name }, 
      JWT_SECRET, 
      { expiresIn: '1d' }
    );

    return NextResponse.json({ 
      message: 'Login berhasil', 
      token, 
      role: user.role, 
      name: user.name, 
      id: user.id, 
      photo_url: user.photo_url 
    });

  } catch (error: any) {
    console.error('Login Error:', error);
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
} 