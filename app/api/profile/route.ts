import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';



export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const [user]: any = await dbPool.query('SELECT id, name, email, role, photo_url, motto FROM users WHERE id = ?', [auth.user?.id]);
    return NextResponse.json(user[0]);
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });

  try {
    const formData = await request.formData();
    const name = formData.get('name') as string;
    const motto = formData.get('motto') as string;
    const photo = formData.get('photo') as File | null;
    
    let query = 'UPDATE users SET name = ?, motto = ? WHERE id = ?';
    let params: any[] = [name, motto, auth.user?.id];

    if (photo && photo.size > 0) {
      const bytes = await photo.arrayBuffer();
      const buffer = Buffer.from(bytes);
      
      const uploadDir = path.join(process.cwd(), 'public/uploads');
      await mkdir(uploadDir, { recursive: true });
      
      const filename = `${Date.now()}-${photo.name.replace(/\s/g, '_')}`;
      const filepath = path.join(uploadDir, filename);
      await writeFile(filepath, buffer);
      
      const photoUrl = `/uploads/${filename}`;
      query = 'UPDATE users SET name = ?, motto = ?, photo_url = ? WHERE id = ?';
      params = [name, motto, photoUrl, auth.user?.id];
    }

    await dbPool.query(query, params);
    return NextResponse.json({ message: 'Profil berhasil diupdate' });
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
}