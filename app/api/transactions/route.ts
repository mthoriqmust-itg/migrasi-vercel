import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import Joi from 'joi';

const transactionSchema = Joi.object({
    category_id: Joi.number().integer().required().messages({ 'any.required': 'Kategori wajib dipilih' }),
    date: Joi.date().max('now').required().messages({ 'date.max': 'Tanggal tidak boleh masa depan!', 'any.required': 'Tanggal wajib diisi' }),
    type: Joi.string().valid('pemasukan', 'pengeluaran').required(),
    amount: Joi.number().positive().required().messages({ 'number.positive': 'Nominal harus > 0!' }),
    note: Joi.string().allow('', null).optional(),
    payment_method: Joi.string().allow('', null).optional(),
    sales_channel: Joi.string().allow('', null).optional()
});

export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const [rows] = await dbPool.query(`
      SELECT t.*, c.name as category_name, u.name as user_name 
      FROM transactions t 
      JOIN categories c ON t.category_id = c.id 
      JOIN users u ON t.user_id = u.id 
      ORDER BY t.date DESC, t.id DESC
    `);
    return NextResponse.json(rows);
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const body = await request.json();
    
    // Validasi Joi
    const { error } = transactionSchema.validate(body);
    if (error) return NextResponse.json({ message: error.details[0].message }, { status: 400 });

    const { category_id, date, type, amount, note, payment_method, sales_channel } = body;
    
    const [result]: any = await dbPool.query(
      'INSERT INTO transactions (user_id, category_id, date, type, amount, note, payment_method, sales_channel) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [auth.user?.id, category_id, date, type, amount, note, payment_method || 'tunai', sales_channel || null]
    );
    return NextResponse.json({ message: 'Transaksi berhasil ditambahkan', id: result.insertId }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}