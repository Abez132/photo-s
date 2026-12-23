import { randomUUID } from 'node:crypto';
import { Queue, Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { EVENT_CHANNELS, type EventChannel, type GalleryEvent } from '@gallery/contracts';
import { env } from './env.js';
import { createLogger } from './logger.js';

const log = createLogger('event-bus');

/**
 * Mediated event bus.
 *
 * The bus is a pair of BullMQ queues on Redis. Each deployable consumer has its
 * own queue, and ROUTING states which channels a consumer subscribes to. This
 * gives topic-style fan-out (one published event, several independent
 * consumers) while keeping per-consumer retries.
 *
 * Trade-off documented in docs/Project-Report.md (Section 5.5): BullMQ is a job queue, not a
 * full broker. For a larger deployment this mapping would move to RabbitMQ
 * topic exchanges or Kafka without touching the components, because they only
 * depend on `publishEvent` / `createConsumer`.
 */
export const CONSUMERS = {
  image: 'gallery.queue.image',
  notification: 'gallery.queue.notification',
} as const;

export type ConsumerName = keyof typeof CONSUMERS;

const ROUTING: Record<EventChannel, ConsumerName[]> = {
  [EVENT_CHANNELS.photoUploaded]: ['image'],
  [EVENT_CHANNELS.photoProcessed]: ['notification'],
  [EVENT_CHANNELS.albumShared]: ['notification'],
  [EVENT_CHANNELS.commentCreated]: ['notification'],
  [EVENT_CHANNELS.paymentSucceeded]: ['notification'],
};

let queueConnection: IORedis | null = null;
let workerConnection: IORedis | null = null;
const queues = new Map<ConsumerName, Queue<GalleryEvent>>();

function redisOptions() {
  return { maxRetriesPerRequest: null as null, enableReadyCheck: true };
}

function getQueue(name: ConsumerName): Queue<GalleryEvent> {
  const existing = queues.get(name);
  if (existing) return existing;
  queueConnection ??= new IORedis(env.redisUrl, redisOptions());
  const queue = new Queue<GalleryEvent>(CONSUMERS[name], {
    connection: queueConnection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: { age: 3600, count: 1000 },
      removeOnFail: { age: 86400 },
    },
  });
  queues.set(name, queue);
  return queue;
}

/** Event as handed to `publishEvent`: the envelope id/timestamp are optional. */
export type UnpublishedEvent = GalleryEvent extends infer E
  ? E extends GalleryEvent
    ? Omit<E, 'id' | 'version' | 'occurredAt'> & { id?: string; occurredAt?: string }
    : never
  : never;

/** Publishes one event to every consumer subscribed to its channel. */
export async function publishEvent(
  event: UnpublishedEvent,
  source: string,
): Promise<void> {
  const envelope = {
    ...event,
    id: event.id ?? randomUUID(),
    version: 1 as const,
    occurredAt: event.occurredAt ?? new Date().toISOString(),
  } as GalleryEvent;

  const targets = ROUTING[envelope.type as EventChannel] ?? [];
  if (targets.length === 0) {
    log.warn('event_without_subscribers', { type: envelope.type });
    return;
  }

  const work = Promise.all(
    targets.map((target) =>
      getQueue(target).add(envelope.type, envelope, {
        // Deterministic job id per queue -> idempotent publishing on retry.
        jobId: `${envelope.id}::${target}`,
      }),
    ),
  );

  try {
    // The upload request must never hang because the bus is slow: cap the wait.
    await Promise.race([
      work,
      new Promise((_, reject) => setTimeout(() => reject(new Error('event bus timeout')), 4000)),
    ]);
    log.info('event_published', { type: envelope.type, id: envelope.id, consumers: targets, source });
  } catch (error) {
    // Publishing is best-effort for the synchronous request path; the record is
    // already persisted and the UI shows PENDING, so a lost event is visible.
    log.error('event_publish_failed', {
      type: envelope.type,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export type EventHandler = (event: GalleryEvent, job: Job<GalleryEvent>) => Promise<void>;

/** Starts a worker for one consumer. Returns a stop function for graceful shutdown. */
export function createConsumer(
  name: ConsumerName,
  handler: EventHandler,
  concurrency = 2,
): { close: () => Promise<void> } {
  workerConnection ??= new IORedis(env.redisUrl, redisOptions());

  const worker = new Worker<GalleryEvent>(
    CONSUMERS[name],
    async (job) => {
      log.info('event_received', { consumer: name, type: job.data.type, id: job.data.id });
      await handler(job.data, job);
    },
    { connection: workerConnection, concurrency },
  );

  worker.on('failed', (job, error) => {
    log.error('event_failed', {
      consumer: name,
      type: job?.data?.type,
      id: job?.data?.id,
      attempts: job?.attemptsMade,
      error: error.message,
    });
  });

  return {
    async close() {
      await worker.close();
    },
  };
}

export async function closeEventBus(): Promise<void> {
  await Promise.all([...queues.values()].map((queue) => queue.close()));
  queues.clear();
  await Promise.all([queueConnection?.quit(), workerConnection?.quit()]);
  queueConnection = null;
  workerConnection = null;
}
