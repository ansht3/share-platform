import Fastify, { type FastifyInstance } from 'fastify';
import websocket from '@fastify/websocket';
import { loadConfig, type AppConfig } from './core/config.js';
import { CryptoService } from './core/crypto.js';
import { DatabaseContext } from './core/db.js';
import { createRedisClient, type RedisLike } from './core/redis.js';
import { TelemetryService } from './core/telemetry.js';
import { registerSecurityPlugins } from './plugins/security.js';
import { createOtpProvider } from './modules/auth/otp-provider.js';
import { AuthService } from './modules/auth/auth.service.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { ListingsService } from './modules/listings/listings.service.js';
import { registerListingsRoutes } from './modules/listings/listings.routes.js';
import { PushNotificationQueue } from './modules/notifications/push-queue.js';
import { ClaimsService } from './modules/claims/claims.service.js';
import { registerClaimsRoutes } from './modules/claims/claims.routes.js';
import { ChatService } from './modules/chat/chat.service.js';
import { registerChatRoutes } from './modules/chat/chat.routes.js';
import { ReviewsService } from './modules/reviews/reviews.service.js';
import { registerReviewsRoutes } from './modules/reviews/reviews.routes.js';
import { R2StorageService } from './modules/media/r2-storage.service.js';
import { GeminiVisionModerationService } from './modules/moderation/gemini-vision.service.js';
import { ReportsService } from './modules/reports/reports.service.js';
import { registerMediaAndModerationRoutes } from './modules/media/media.routes.js';

export interface AppContext {
  config: AppConfig;
  db: DatabaseContext;
  redis: RedisLike;
  crypto: CryptoService;
  telemetry: TelemetryService;
  authService: AuthService;
  listingsService: ListingsService;
  pushQueue: PushNotificationQueue;
  claimsService: ClaimsService;
  chatService: ChatService;
  reviewsService: ReviewsService;
  r2Service: R2StorageService;
  moderationService: GeminiVisionModerationService;
  reportsService: ReportsService;
}

export interface BuiltApp {
  app: FastifyInstance;
  ctx: AppContext;
}

export async function buildApp(overrides: Partial<AppConfig> = {}): Promise<BuiltApp> {
  const config: AppConfig = { ...loadConfig(), ...overrides };
  const telemetry = new TelemetryService(config);
  const db = new DatabaseContext(config);
  const redis = createRedisClient(config);
  const crypto = new CryptoService(config);
  const otpProvider = createOtpProvider(config);
  const authService = new AuthService(config, db, redis, crypto, otpProvider);
  const listingsService = new ListingsService(db, redis);
  const pushQueue = new PushNotificationQueue(config, telemetry);
  const claimsService = new ClaimsService(db, listingsService, pushQueue);
  const chatService = new ChatService(db, pushQueue);
  const reviewsService = new ReviewsService(db);
  const r2Service = new R2StorageService(config);
  const moderationService = new GeminiVisionModerationService(config);
  const reportsService = new ReportsService(db, listingsService);

  const app = Fastify({ logger: false });

  await app.register(websocket);
  await registerSecurityPlugins(app, { config, crypto, redis });

  // OpenTelemetry latency hook
  app.addHook('onRequest', async (req) => {
    (req as unknown as { _spanStart?: number })._spanStart = performance.now();
  });
  app.addHook('onResponse', async (req, reply) => {
    const start = (req as unknown as { _spanStart?: number })._spanStart;
    if (start !== undefined) {
      const durationMs = performance.now() - start;
      const route = req.routeOptions?.url || req.url;
      telemetry.recordLatency(`${req.method} ${route}`, durationMs);
      telemetry.logger.info(
        { method: req.method, route, statusCode: reply.statusCode, durationMs: Number(durationMs.toFixed(2)) },
        'http.request',
      );
    }
  });

  app.setErrorHandler((err, _req, reply) => {
    telemetry.captureException(err);
    const fastifyErr = err as { statusCode?: number; message?: string };
    const statusCode = fastifyErr.statusCode || 500;
    reply.code(statusCode).send({
      error: statusCode >= 500 ? 'internal_error' : 'request_error',
      message: statusCode >= 500 ? 'Internal server error' : (fastifyErr.message || 'Bad request'),
    });
  });

  // Liveness & readiness probes for Cloud Run / ECS / Kubernetes
  app.get('/health/live', async () => ({ status: 'alive', service: config.otelServiceName }));
  app.get('/health/ready', async (_req, reply) => {
    const dbHealthy = await db.healthCheck();
    if (!dbHealthy) {
      return reply.code(503).send({ status: 'not_ready' });
    }
    return { status: 'ready', storageMode: db.mode };
  });
  app.get('/metrics', async () => ({ metrics: telemetry.getMetricsSnapshot() }));

  registerAuthRoutes(app, { authService, crypto });
  registerListingsRoutes(app, { listingsService, crypto });
  registerClaimsRoutes(app, { db, claimsService, crypto });
  registerChatRoutes(app, { chatService, crypto });
  registerReviewsRoutes(app, { reviewsService, crypto });
  registerMediaAndModerationRoutes(app, { r2Service, moderationService, reportsService, crypto });

  app.addHook('onClose', async () => {
    await Promise.all([db.close(), redis.close()]);
  });

  return {
    app,
    ctx: {
      config,
      db,
      redis,
      crypto,
      telemetry,
      authService,
      listingsService,
      pushQueue,
      claimsService,
      chatService,
      reviewsService,
      r2Service,
      moderationService,
      reportsService,
    },
  };
}
