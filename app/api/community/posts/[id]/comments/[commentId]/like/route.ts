import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { commentId } = await params;
  const userId = auth.user?.id;

  try {
    const [existing]: any = await dbPool.query('SELECT * FROM comment_likes WHERE comment_id = ? AND user_id = ?', [commentId, userId]);
    if (existing.length > 0) {
      await dbPool.query('DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?', [commentId, userId]);
    } else {
      await dbPool.query('INSERT INTO comment_likes (comment_id, user_id) VALUES (?, ?)', [commentId, userId]);
    }
    return NextResponse.json({ message: 'Like berhasil' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}