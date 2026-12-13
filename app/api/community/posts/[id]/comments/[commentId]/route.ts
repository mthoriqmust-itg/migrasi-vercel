import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { commentId } = await params;
  const { content } = await request.json();

  try {
    const [comment]: any = await dbPool.query('SELECT user_id, created_at FROM comments WHERE id = ?', [commentId]);
    if (comment.length === 0) return NextResponse.json({ message: 'Komentar tidak ditemukan' }, { status: 404 });
    if (comment[0].user_id !== auth.user?.id) return NextResponse.json({ message: 'Akses ditolak' }, { status: 403 });

    const timeDiff = new Date().getTime() - new Date(comment[0].created_at).getTime();
    if (timeDiff > 300000) return NextResponse.json({ message: 'Waktu edit (5 menit) habis.' }, { status: 403 });

    await dbPool.query('UPDATE comments SET content = ? WHERE id = ?', [content, commentId]);
    return NextResponse.json({ message: 'Komentar berhasil diedit' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ commentId: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { commentId } = await params;

  try {
    const [comment]: any = await dbPool.query('SELECT c.user_id, p.user_id as post_owner FROM comments c JOIN posts p ON c.post_id = p.id WHERE c.id = ?', [commentId]);
    if (auth.user?.role !== 'admin' && comment[0].user_id !== auth.user?.id && comment[0].post_owner !== auth.user?.id) {
      return NextResponse.json({ message: 'Akses ditolak' }, { status: 403 });
    }
    await dbPool.query('DELETE FROM comments WHERE id = ?', [commentId]);
    return NextResponse.json({ message: 'Komentar dihapus' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}