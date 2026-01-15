import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// GET /api/interviews/:id - Get interview details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser()

  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const interview = await prisma.interview.findFirst({
    where: { id },
    include: {
      job: {
        select: { id: true, title: true, description: true, userId: true },
      },
    },
  })

  if (!interview) {
    return NextResponse.json({ error: 'Interview not found' }, { status: 404 })
  }

  // Verify ownership
  if (interview.job.userId !== authUser.userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return NextResponse.json({ interview })
}

// PATCH /api/interviews/:id - Update interview (status, transcript, etc.)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser()

  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const interview = await prisma.interview.findFirst({
    where: { id },
    include: { job: { select: { userId: true } } },
  })

  if (!interview || interview.job.userId !== authUser.userId) {
    return NextResponse.json({ error: 'Interview not found' }, { status: 404 })
  }

  try {
    const updates = await request.json()

    // Only allow specific fields to be updated
    const allowedFields = ['status', 'questionIndex', 'transcript', 'liveSignals', 'evaluation', 'mediaUrl']
    const filteredUpdates: Record<string, unknown> = {}

    for (const key of allowedFields) {
      if (key in updates) {
        filteredUpdates[key] = updates[key]
      }
    }

    const updated = await prisma.interview.update({
      where: { id },
      data: filteredUpdates,
    })

    return NextResponse.json({ interview: updated })
  } catch (error) {
    console.error('Update interview error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
