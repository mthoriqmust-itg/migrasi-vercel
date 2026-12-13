import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { id } = await params;
    const body = await request.json();
    const { category_id, date, type, amount, note, payment_method, sales_channel } = body;

    const [trx]: any = await dbPool.query('SELECT user_id FROM transactions WHERE id = ?', [id]);
    if (trx.length === 0) return NextResponse.json({ message: 'Transaksi tidak ditemukan' }, { status: 404 });

    if (auth.user?.role !== 'admin' && auth.user?.id !== trx[0].user_id) {
      return NextResponse.json({ message: 'Akses ditolak.' }, { status: 403 });
    }

    await dbPool.query(
      'UPDATE transactions SET category_id=?, date=?, type=?, amount=?, note=?, payment_method=?, sales_channel=? WHERE id=?',
      [category_id, date, type, amount, note, payment_method, sales_channel, id]
    );
    return NextResponse.json({ message: 'Transaksi berhasil diupdate' });
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const { id } = await params;

    const [trx]: any = await dbPool.query('SELECT user_id FROM transactions WHERE id = ?', [id]);
    if (trx.length === 0) return NextResponse.json({ message: 'Transaksi tidak ditemukan' }, { status: 404 });

    if (auth.user?.role !== 'admin' && auth.user?.id !== trx[0].user_id) {
      return NextResponse.json({ message: 'Akses ditolak.' }, { status: 403 });
    }

    await dbPool.query('DELETE FROM transactions WHERE id=?', [id]);
    return NextResponse.json({ message: 'Transaksi berhasil dihapus' });
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}