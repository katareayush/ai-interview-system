import { Queue, Worker, QueueEvents, Job } from 'bullmq';
import { createRedisConnection } from './redis';

// Upstash Redis connection options for BullMQ
const connection = createRedisConnection();

// Interview evaluation queue
export const evaluationQueue = new Queue('interview-evaluation', {
  connection,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
  },
});

// Queue events for monitoring
export const evaluationQueueEvents = new QueueEvents('interview-evaluation', {
  connection: createRedisConnection(),
});

// Type for evaluation job data
export interface EvaluationJobData {
  interviewId: string;
  userId: string;
}

// Add a job to the evaluation queue
export async function addEvaluationJob(data: EvaluationJobData): Promise<Job<EvaluationJobData>> {
  return evaluationQueue.add('evaluate', data, {
    jobId: `eval-${data.interviewId}`,
  });
}

// Create worker for processing evaluation jobs (use in a separate worker process)
export function createEvaluationWorker(
  processor: (job: Job<EvaluationJobData>) => Promise<void>
): Worker<EvaluationJobData> {
  return new Worker('interview-evaluation', processor, {
    connection: createRedisConnection(),
    concurrency: 5,
  });
}

// Graceful shutdown
export async function closeQueues(): Promise<void> {
  await evaluationQueue.close();
  await evaluationQueueEvents.close();
  await connection.quit();
}
