import { NextRequest, NextResponse } from 'next/server'
import { getAuthUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'

// POST /api/interviews/:id/chunks - Upload a media chunk
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser()

  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  // Verify interview ownership
  const interview = await prisma.interview.findFirst({
    where: { id },
    include: { job: { select: { userId: true } } },
  })

  if (!interview || interview.job.userId !== authUser.userId) {
    return NextResponse.json({ error: 'Interview not found' }, { status: 404 })
  }

  try {
    const formData = await request.formData()
    const chunk = formData.get('chunk') as File
    const index = formData.get('index') as string

    if (!chunk || index === null) {
      return NextResponse.json({ error: 'Missing chunk or index' }, { status: 400 })
    }

    // Create uploads directory if it doesn't exist
    const uploadDir = join(process.cwd(), 'uploads', id)
    await mkdir(uploadDir, { recursive: true })

    // Write chunk to disk
    const buffer = Buffer.from(await chunk.arrayBuffer())
    const filename = `chunk-${index.padStart(4, '0')}.webm`
    const filepath = join(uploadDir, filename)

    await writeFile(filepath, buffer)

    return NextResponse.json({ success: true, filename })
  } catch (error) {
    console.error('Chunk upload error:', error)
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 })
  }
}
