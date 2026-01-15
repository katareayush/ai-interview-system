import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// POST /api/interviews/:id/complete - Mark interview as completed and trigger evaluation
export async function POST(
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

  if (interview.status !== 'LIVE' && interview.status !== 'PENDING') {
    return NextResponse.json(
      { error: 'Interview already completed' },
      { status: 400 }
    )
  }

  try {
    // Get final transcript from request body if provided
    const body = await request.json().catch(() => ({}))

    // Update interview status to COMPLETED
    await prisma.interview.update({
      where: { id },
      data: {
        status: 'COMPLETED',
        ...(body.transcript && { transcript: body.transcript }),
        ...(body.liveSignals && { liveSignals: body.liveSignals }),
      },
    })

    // Trigger evaluation in background (fire and forget)
    const baseUrl = request.nextUrl.origin
    fetch(`${baseUrl}/api/interviews/${id}/evaluate`, {
      method: 'POST',
      headers: {
        Cookie: request.headers.get('cookie') || '',
      },
    }).catch(console.error)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Complete interview error:', error)
    return NextResponse.json(
      { error: 'Failed to complete interview' },
      { status: 500 }
    )
  }
}
