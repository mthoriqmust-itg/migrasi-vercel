import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { id } = await params; // id ini adalah sessionId
    const userId = auth.user?.id;

    // Opsional tapi disarankan: Pastikan sesi ini memang milik user yang login
    const [session]: any = await dbPool.query('SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?', [id, userId]);
    if (session.length === 0) {
      return NextResponse.json({ message: 'Sesi tidak ditemukan atau akses ditolak' }, { status: 404 });
    }

    // Ambil semua pesan dari sesi tersebut, urutkan dari yang paling lama
    const [messages]: any = await dbPool.query(
      'SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC', 
      [id]
    );

    return NextResponse.json(messages);
  } catch (err: any) { 
    console.error("Error Get Messages:", err.message);
    return NextResponse.json({ message: err.message }, { status: 500 }); 
  }
}