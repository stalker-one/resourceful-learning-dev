import { log } from '../../core/logger/index.js';
export async function initQueues() {
  if (process.env.ENABLE_QUEUES !== 'true') {
    log.log('Queues disabled. Set ENABLE_QUEUES=true to enable.');
    return { enabled: false };
  }
  try {
    const { Queue, Worker, QueueScheduler } = await import('bullmq');
    const connection = process.env.REDIS_URL
      ? { url: process.env.REDIS_URL }
      : {
          host: process.env.REDIS_HOST || '127.0.0.1',
          port: parseInt(process.env.REDIS_PORT || '6379', 10),
          db: parseInt(process.env.REDIS_DB || '0', 10),
        };

    const resourceQueue = new Queue('resource-processing', { connection });
    const scheduler = new QueueScheduler('resource-processing', { connection });
    const worker = new Worker(
      'resource-processing',
      async (job) => {
        // Minimal example: log and return
        log.log('[Queue] processing job', job.name, job.id, job.data);
        return { ok: true };
      },
      { connection, concurrency: parseInt(process.env.QUEUE_CONCURRENCY || '4', 10) }
    );

    worker.on('completed', (job) => log.log('[Queue] completed', job.id));
    worker.on('failed', (job, err) => log.error('[Queue] failed', job?.id, err?.message));

    global.__queues = { resourceQueue, scheduler, worker };
    log.log('Queues initialized');
    return { enabled: true };
  } catch (err) {
    log.warn('BullMQ not available or failed to init queues:', err.message);
    return { enabled: false, error: err.message };
  }
}

export function enqueueResourceProcessing(data) {
  const q = global.__queues?.resourceQueue;
  if (!q) return false;
  q.add('process', data, { attempts: 3, backoff: { type: 'exponential', delay: 2000 } });
  return true;
}