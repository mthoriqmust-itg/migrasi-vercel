import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const [chats]: any = await dbPool.query('SELECT c.*, u.name, u.photo_url, u.role FROM general_chats c JOIN users u ON c.user_id = u.id ORDER BY c.created_at ASC LIMIT 50');
    return NextResponse.json(chats);
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}

export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { message } = await request.json();

  try {
    await dbPool.query('INSERT INTO general_chats (user_id, message) VALUES (?, ?)', [auth.user?.id, message]);
    return NextResponse.json({ message: 'Pesan terkirim' }, { status: 201 });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}