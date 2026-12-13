import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const { id } = await params;
  const { content, parent_id } = await request.json();

  try {
    await dbPool.query('INSERT INTO comments (post_id, user_id, content, parent_id) VALUES (?, ?, ?, ?)', [id, auth.user?.id, content, parent_id || null]);
    return NextResponse.json({ message: 'Komentar ditambahkan' }, { status: 201 });
  } catch (error: any) { return NextResponse.json({ message: error.message }, { status: 500 }); }
}