import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { id } = await params;
  const { content } = await request.json();

  try {
    const [post]: any = await dbPool.query('SELECT user_id, created_at FROM posts WHERE id = ?', [id]);
    if (post[0].user_id !== auth.user?.id) return NextResponse.json({ message: 'Akses ditolak' }, { status: 403 });
    const hoursDiff = Math.abs(new Date().getTime() - new Date(post[0].created_at).getTime()) / 36e5;
    if (hoursDiff > 24) return NextResponse.json({ message: 'Waktu edit (24 jam) habis' }, { status: 403 });
    
    await dbPool.query('UPDATE posts SET content = ? WHERE id = ?', [content, id]);
    return NextResponse.json({ message: 'Postingan diupdate' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { id } = await params;

  try {
    const [post]: any = await dbPool.query('SELECT user_id FROM posts WHERE id = ?', [id]);
    if (auth.user?.role !== 'admin' && post[0].user_id !== auth.user?.id) {
      return NextResponse.json({ message: 'Akses ditolak' }, { status: 403 });
    }
    await dbPool.query('DELETE FROM posts WHERE id = ?', [id]);
    return NextResponse.json({ message: 'Postingan dihapus' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}