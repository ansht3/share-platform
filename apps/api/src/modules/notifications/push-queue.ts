import type { PushNotificationJob } from '@pass-it-on/shared';
import type { AppConfig } from '../../core/config.js';
import type { TelemetryService } from '../../core/telemetry.js';

export interface PushProvider {
  readonly name: 'mock' | 'fcm';
  send(job: PushNotificationJob): Promise<void>;
}

export class MockPushProvider implements PushProvider {
  public readonly name = 'mock' as const;
  public readonly delivered: PushNotificationJob[] = [];

  public async send(job: PushNotificationJob): Promise<void> {
    this.delivered.push(job);
  }
}

export class FcmPushProvider implements PushProvider {
  public readonly name = 'fcm' as const;

  constructor(private readonly serverKey: string) {}

  public async send(job: PushNotificationJob): Promise<void> {
    const res = await fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        Authorization: `key=${this.serverKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: `/topics/user_${job.recipientUserId}`,
        notification: { title: job.title, body: job.body },
        data: { type: job.type, ...job.data },
      }),
    });
    if (!res.ok) {
      throw new Error(`FCM delivery failed with HTTP ${res.status}`);
    }
  }
}

export interface DeadLetterEntry {
  job: PushNotificationJob;
  attempts: number;
  lastError: string;
  failedAt: string;
}

/**
 * Retryable async notification queue with Dead-Letter Queue (DLQ).
 * Designed to mirror BullMQ semantics in-process for deterministic tests and scale out via Redis/BullMQ in production.
 */
export class PushNotificationQueue {
  public readonly dlq: DeadLetterEntry[] = [];
  private readonly provider: PushProvider;
  private readonly maxAttempts = 3;

  constructor(
    config: AppConfig,
    private readonly telemetry: TelemetryService,
    providerOverride?: PushProvider,
  ) {
    this.provider =
      providerOverride ??
      (config.fcmServerKey ? new FcmPushProvider(config.fcmServerKey) : new MockPushProvider());
  }

  public get mockProvider(): MockPushProvider | null {
    return this.provider instanceof MockPushProvider ? this.provider : null;
  }

  public enqueue(job: PushNotificationJob): void {
    queueMicrotask(() => {
      void this.processWithRetry(job, 1);
    });
  }

  private async processWithRetry(job: PushNotificationJob, attempt: number): Promise<void> {
    try {
      await this.provider.send(job);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (attempt < this.maxAttempts) {
        setTimeout(() => {
          void this.processWithRetry(job, attempt + 1);
        }, attempt * 50);
        return;
      }

      this.dlq.push({
        job,
        attempts: attempt,
        lastError: message,
        failedAt: new Date().toISOString(),
      });
      this.telemetry.logger.warn(
        { recipientUserId: job.recipientUserId, type: job.type, error: message },
        'push.dlq.enqueued',
      );
    }
  }
}
