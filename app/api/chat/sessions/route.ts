import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';



export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  try {
    const [rows] = await dbPool.query('SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY is_pinned DESC, updated_at DESC', [auth.user?.id]);
    return NextResponse.json(rows);
  } catch (err: any) { return NextResponse.json({ message: err.message }, { status: 500 }); }
}

export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  
  try {
    if (!auth.user?.id) {
       return NextResponse.json({ message: 'User ID tidak ditemukan di token' }, { status: 400 });
    }

    // PASTIKAN QUERY INSERT-NYA SEPERTI INI
    const [result]: any = await dbPool.query(
      'INSERT INTO chat_sessions (user_id, title) VALUES (?, ?)', 
      [auth.user.id, 'Percakapan Baru']
    );
    
    const [newSession]: any = await dbPool.query('SELECT * FROM chat_sessions WHERE id = ?', [result.insertId]);
    
    return NextResponse.json(newSession[0]);
  } catch (err: any) { 
    console.error("POST Session Error (Database):", err.message); 
    return NextResponse.json({ message: 'Gagal membuat sesi', error: err.message }, { status: 500 }); 
  }
}