import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; commentId: string }> }
) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    // ✅ WAJIB: await params di Next.js 15+
    const { id: postId, commentId } = await params;

    // Ambil user id dari token (sesuaikan dengan struktur payload auth Anda)
    const userId = auth.user?.id;
    if (!userId) {
      return NextResponse.json({ message: 'User ID tidak ditemukan' }, { status: 401 });
    }

    // Cek apakah user sudah pernah like komentar ini
    const [existing]: any = await dbPool.query(
      'SELECT id FROM comment_likes WHERE comment_id = ? AND user_id = ?',
      [commentId, userId]
    );

    if (existing.length > 0) {
      // Sudah like → unlike (hapus)
      await dbPool.query(
        'DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?',
        [commentId, userId]
      );
      return NextResponse.json({ message: 'Unlike berhasil', liked: false });
    } else {
      // Belum like → like (tambah)
      await dbPool.query(
        'INSERT INTO comment_likes (comment_id, user_id) VALUES (?, ?)',
        [commentId, userId]
      );
      return NextResponse.json({ message: 'Like berhasil', liked: true });
    }
  } catch (err: any) {
    console.error('Error Like Comment:', err.message);
    // Tangani error duplikat dari MySQL agar tidak 500 mentah
    if (err.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ message: 'Komentar sudah di-like', liked: true });
    }
    return NextResponse.json(
      { message: 'Gagal memproses like komentar', error: err.message },
      { status: 500 }
    );
  }
}