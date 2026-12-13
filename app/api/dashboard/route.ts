import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  if (auth.user?.role !== 'admin') return NextResponse.json({ message: 'Khusus Admin' }, { status: 403 });

  try {
    const [income]: any = await dbPool.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'pemasukan'");
    const [expense]: any = await dbPool.query("SELECT SUM(amount) as total FROM transactions WHERE type = 'pengeluaran'");

    const totalPemasukan = income[0].total || 0;
    const totalPengeluaran = expense[0].total || 0;
    const selisih = totalPemasukan - totalPengeluaran;

    return NextResponse.json({
      total_pemasukan: totalPemasukan,
      total_pengeluaran: totalPengeluaran,
      selisih: selisih
    });
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}