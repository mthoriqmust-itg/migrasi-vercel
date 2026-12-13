import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    const { id } = await params;
    const { is_active } = await request.json();
    
    if (auth.user?.id == Number(id)) {
      return NextResponse.json({ message: 'Tidak bisa menonaktifkan akun sendiri!' }, { status: 400 });
    }
    
    await dbPool.query('UPDATE users SET is_active=? WHERE id=?', [is_active, id]);
    return NextResponse.json({ message: `Status diubah menjadi ${is_active ? 'Aktif' : 'Nonaktif'}` });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}