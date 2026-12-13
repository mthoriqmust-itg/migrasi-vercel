import { NextResponse } from 'next/server';
import { dbPool } from '@/lib/db';
import { verifyToken } from '@/lib/auth';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

// GET: Ambil semua postingan
export async function GET(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const userId = auth.user?.id;

  try {
    const query = `
        SELECT p.*, u.name, u.photo_url, u.motto, u.role,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
        (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id AND l.user_id = ?) as is_liked
        FROM posts p JOIN users u ON p.user_id = u.id 
        ORDER BY p.post_type = 'announcement' DESC, p.created_at DESC
    `;
    const [posts]: any = await dbPool.query(query, [userId]);

    for (let post of posts) {
        // PERBAIKAN: Cek apakah images sudah berupa Array atau masih String
        let parsedImages = [];
        if (post.images) {
            if (typeof post.images === 'string') {
                try { parsedImages = JSON.parse(post.images); } catch (e) { parsedImages = []; }
            } else if (Array.isArray(post.images)) {
                parsedImages = post.images;
            }
        }
        post.images = parsedImages;
        if (post.image_url) post.images.push(post.image_url);

        const [comments]: any = await dbPool.query(
            `SELECT c.*, u.name, u.photo_url, u.role,
            (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) as like_count,
            (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = ?) as is_liked,
            pu.name as reply_to_name
             FROM comments c 
             JOIN users u ON c.user_id = u.id 
             LEFT JOIN comments pc ON c.parent_id = pc.id
             LEFT JOIN users pu ON pc.user_id = pu.id
             WHERE c.post_id = ? 
             ORDER BY c.is_pinned DESC, c.created_at ASC`, [userId, post.id]
        );
        post.comments = comments;
    }
    return NextResponse.json(posts);
  } catch (error: any) { 
    console.error("GET Posts Error:", error);
    return NextResponse.json({ message: error.message }, { status: 500 }); 
  }
}

// POST: Buat postingan baru + Upload Gambar
export async function POST(request: Request) {
  const auth = verifyToken(request);
  if (auth.error) return NextResponse.json({ message: auth.error }, { status: auth.status });
  const userId = auth.user?.id;

  try {
    const formData = await request.formData();
    const content = formData.get('content') as string;
    const post_type = formData.get('post_type') as string || 'normal';
    const images = formData.getAll('images') as File[];

    let imagesArr: string[] = [];
    if (images && images.length > 0) {
      const uploadDir = path.join(process.cwd(), 'public/uploads');
      await mkdir(uploadDir, { recursive: true });

      for (const file of images) {
        if (file.size > 0) {
          const bytes = await file.arrayBuffer();
          const buffer = Buffer.from(bytes);
          const filename = `${Date.now()}-${file.name.replace(/\s/g, '_')}`;
          await writeFile(path.join(uploadDir, filename), buffer);
          imagesArr.push(`/uploads/${filename}`);
        }
      }
    }

    // Karena kolomnya JSON, kita bisa langsung passing array-nya (mysql2 akan handle)
    // Atau kalau mau aman, stringify dulu.
    const imagesJson = JSON.stringify(imagesArr);
    const type = (auth.user?.role === 'admin' && post_type === 'announcement') ? 'announcement' : 'normal';

    await dbPool.query(
      'INSERT INTO posts (user_id, content, images, post_type) VALUES (?, ?, ?, ?)', 
      [userId, content, imagesJson, type]
    );
    
    return NextResponse.json({ message: 'Postingan berhasil dibuat' }, { status: 201 });
  } catch (error: any) { 
    console.error("POST Post Error:", error);
    return NextResponse.json({ message: error.message }, { status: 500 }); 
  }
}