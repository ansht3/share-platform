import crypto from 'node:crypto';

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  corsOrigins: string[];
  storageMode: 'memory' | 'postgres';
  databaseUrl?: string;
  databaseReplicaUrl?: string;
  redisUrl?: string;
  phoneHmacPepper: string;
  piiEncryptionKey: string;
  jwtPrivateKeyPem: string;
  jwtPublicKeyPem: string;
  jwtIssuer: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  otpProvider: 'mock' | 'twilio' | 'firebase';
  mockOtpCode: string;
  s3Endpoint?: string;
  s3Bucket: string;
  cdnBaseUrl: string;
  geminiApiKey?: string;
  fcmServerKey?: string;
  sentryDsn?: string;
  otelServiceName: string;
}

let cachedDevKeyPair: { privateKey: string; publicKey: string } | null = null;

function getOrGenerateDevRsaKeys(): { privateKey: string; publicKey: string } {
  if (!cachedDevKeyPair) {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    cachedDevKeyPair = { privateKey, publicKey };
  }
  return cachedDevKeyPair;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = (env.NODE_ENV as AppConfig['nodeEnv']) || 'development';
  const hasPem = Boolean(env.JWT_PRIVATE_KEY_PEM && env.JWT_PUBLIC_KEY_PEM);
  const devKeys = hasPem ? null : getOrGenerateDevRsaKeys();

  return {
    nodeEnv,
    port: Number(env.PORT || 4000),
    host: env.HOST || '0.0.0.0',
    corsOrigins: (env.CORS_ORIGINS || 'http://localhost:8081,http://localhost:19006')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    storageMode: env.DATABASE_URL && env.STORAGE_MODE !== 'memory' ? 'postgres' : 'memory',
    databaseUrl: env.DATABASE_URL,
    databaseReplicaUrl: env.DATABASE_REPLICA_URL || env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    phoneHmacPepper: env.PHONE_HMAC_PEPPER || 'pass-it-on-dev-pepper-change-in-prod',
    piiEncryptionKey:
      env.PII_ENCRYPTION_KEY ||
      crypto.createHash('sha256').update('pass-it-on-dev-pii-key').digest('hex'),
    jwtPrivateKeyPem: env.JWT_PRIVATE_KEY_PEM?.replace(/\\n/g, '\n') || devKeys!.privateKey,
    jwtPublicKeyPem: env.JWT_PUBLIC_KEY_PEM?.replace(/\\n/g, '\n') || devKeys!.publicKey,
    jwtIssuer: env.JWT_ISSUER || 'pass-it-on-api',
    accessTokenTtlSeconds: Number(env.ACCESS_TOKEN_TTL_SECONDS || 900), // 15m
    refreshTokenTtlSeconds: Number(env.REFRESH_TOKEN_TTL_SECONDS || 60 * 60 * 24 * 30), // 30d
    otpProvider: (env.OTP_PROVIDER as AppConfig['otpProvider']) || 'mock',
    mockOtpCode: env.MOCK_OTP_CODE || '123456',
    s3Endpoint: env.S3_ENDPOINT,
    s3Bucket: env.S3_BUCKET || 'pass-it-on-media',
    cdnBaseUrl: env.CDN_BASE_URL || 'https://cdn.passiton.local',
    geminiApiKey: env.GEMINI_API_KEY,
    fcmServerKey: env.FCM_SERVER_KEY,
    sentryDsn: env.SENTRY_DSN,
    otelServiceName: env.OTEL_SERVICE_NAME || 'pass-it-on-api',
  };
}
