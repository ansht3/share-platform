import crypto from 'node:crypto';
import pino from 'pino';
import type { AppConfig } from './config.js';

export interface LatencyMetricSummary {
  count: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export class TelemetryService {
  public readonly logger: pino.Logger;
  private readonly samples = new Map<string, number[]>();
  private readonly sentryDsn?: string;

  constructor(config: AppConfig) {
    this.sentryDsn = config.sentryDsn;
    this.logger = pino({
      name: config.otelServiceName,
      level: config.nodeEnv === 'test' ? 'silent' : 'info',
      redact: {
        paths: ['req.headers.authorization', 'phone', 'phoneHash', 'homeLocation', 'refreshToken'],
        censor: '[REDACTED]',
      },
    });
  }

  public startSpan(name: string, attributes: Record<string, string | number> = {}) {
    const traceId = crypto.randomBytes(16).toString('hex');
    const spanId = crypto.randomBytes(8).toString('hex');
    const startedAt = performance.now();

    return {
      traceId,
      spanId,
      end: (status: 'ok' | 'error' = 'ok') => {
        const durationMs = performance.now() - startedAt;
        this.recordLatency(name, durationMs);
        this.logger.debug(
          { traceId, spanId, span: name, durationMs: Number(durationMs.toFixed(2)), status, ...attributes },
          'otel.span',
        );
        return durationMs;
      },
    };
  }

  public recordLatency(metricName: string, durationMs: number): void {
    const arr = this.samples.get(metricName) ?? [];
    arr.push(durationMs);
    if (arr.length > 1000) arr.shift();
    this.samples.set(metricName, arr);
  }

  public getMetricsSnapshot(): Record<string, LatencyMetricSummary> {
    const out: Record<string, LatencyMetricSummary> = {};
    for (const [key, values] of this.samples.entries()) {
      const sorted = [...values].sort((a, b) => a - b);
      const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
      const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
      const max = sorted[sorted.length - 1] ?? 0;
      out[key] = {
        count: sorted.length,
        p50Ms: Number(p50.toFixed(2)),
        p95Ms: Number(p95.toFixed(2)),
        maxMs: Number(max.toFixed(2)),
      };
    }
    return out;
  }

  public captureException(err: unknown, context: Record<string, unknown> = {}): void {
    this.logger.error({ err, sentryEnabled: Boolean(this.sentryDsn), ...context }, 'unhandled.exception');
  }
}
