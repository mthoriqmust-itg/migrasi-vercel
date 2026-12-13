import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

// Menangani Rename (Ubah Judul) dan Pin
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { id } = await params;
    const { title, is_pinned } = await request.json();

    // Query ini akan mengupdate title atau is_pinned, tergantung mana yang dikirim dari frontend
    await dbPool.query(
      'UPDATE chat_sessions SET title = COALESCE(?, title), is_pinned = COALESCE(?, is_pinned) WHERE id = ? AND user_id = ?', 
      [title, is_pinned, id, auth.user?.id]
    );
    
    return NextResponse.json({ message: 'Sesi berhasil diupdate' });
  } catch (err: any) { 
    console.error("Error Update Session:", err.message);
    return NextResponse.json({ message: err.message }, { status: 500 }); 
  }
}

// Menangani Hapus Sesi
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { id } = await params;
    
    // Hapus sesi berdasarkan ID dan User ID (biar user ga bisa hapus chat orang lain)
    await dbPool.query('DELETE FROM chat_sessions WHERE id = ? AND user_id = ?', [id, auth.user?.id]);
    
    return NextResponse.json({ message: 'Sesi berhasil dihapus' });
  } catch (err: any) { 
    console.error("Error Delete Session:", err.message);
    return NextResponse.json({ message: err.message }, { status: 500 }); 
  }
}