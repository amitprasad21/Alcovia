import { Redis } from 'ioredis';
import { env } from '../config/env.js';

// Ensure Upstash URLs always use TLS (rediss://) even if configured as redis://
const normalizedRedisUrl =
  env.REDIS_URL.includes('.upstash.io') && env.REDIS_URL.startsWith('redis://')
    ? env.REDIS_URL.replace(/^redis:\/\//, 'rediss://')
    : env.REDIS_URL;

export const redisConnection = new Redis(normalizedRedisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  ...(normalizedRedisUrl.startsWith('rediss://')
    ? { tls: { rejectUnauthorized: false } }
    : {}),
});
