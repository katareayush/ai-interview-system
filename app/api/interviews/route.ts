import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// POST /api/interviews - Create interview for a job
export async function POST(request: NextRequest) {
  const authUser = await getAuthUser()

  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { jobId } = await request.json()

    if (!jobId) {
      return NextResponse.json({ error: 'Job ID is required' }, { status: 400 })
    }

    // Verify job belongs to user
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId: authUser.userId },
    })

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 })
    }

    const interview = await prisma.interview.create({
      data: {
        jobId,
        status: 'PENDING',
        questionIndex: 0,
        transcript: [],
        liveSignals: {},
      },
    })

    return NextResponse.json({ interview }, { status: 201 })
  } catch (error) {
    console.error('Create interview error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
