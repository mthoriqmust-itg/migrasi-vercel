import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { id } = await params;
  const userId = auth.user?.id;

  try {
    const [existing]: any = await dbPool.query('SELECT * FROM likes WHERE post_id = ? AND user_id = ?', [id, userId]);
    if (existing.length > 0) {
      await dbPool.query('DELETE FROM likes WHERE post_id = ? AND user_id = ?', [id, userId]);
    } else {
      await dbPool.query('INSERT INTO likes (post_id, user_id) VALUES (?, ?)', [id, userId]);
    }
    return NextResponse.json({ message: 'Like berhasil' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}