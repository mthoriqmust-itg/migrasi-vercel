import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { commentId } = await params;
  const { is_pinned } = await request.json();

  try {
    const [comment]: any = await dbPool.query('SELECT p.user_id as post_owner FROM comments c JOIN posts p ON c.post_id = p.id WHERE c.id = ?', [commentId]);
    if (comment[0].post_owner !== auth.user?.id) return NextResponse.json({ message: 'Hanya pemilik post yang bisa pin' }, { status: 403 });
    
    await dbPool.query('UPDATE comments SET is_pinned = ? WHERE id = ?', [is_pinned, commentId]);
    return NextResponse.json({ message: 'Status pin diubah' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}