import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import bcrypt from 'bcryptjs';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    const { id } = await params;
    const { name, email, password, role } = await request.json();

    if (password && password.trim() !== "") {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      await dbPool.query('UPDATE users SET name=?, email=?, password=?, role=? WHERE id=?', [name, email, hashedPassword, role, id]);
    } else {
      await dbPool.query('UPDATE users SET name=?, email=?, role=? WHERE id=?', [name, email, role, id]);
    }
    return NextResponse.json({ message: 'Data karyawan berhasil diupdate' });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    const { id } = await params;
    if (auth.user?.id == Number(id)) {
      return NextResponse.json({ message: 'Tidak bisa menghapus akun sendiri!' }, { status: 400 });
    }
    await dbPool.query('DELETE FROM users WHERE id=?', [id]);
    return NextResponse.json({ message: 'Karyawan berhasil dihapus' });
  } catch (error: any) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return NextResponse.json({ message: 'Karyawan punya riwayat transaksi. Nonaktifkan saja.' }, { status: 400 });
    }
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}