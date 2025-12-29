import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { getEnv } from '@app/config';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;

  onModuleInit() {
    const host = getEnv('REDIS_HOST') as string;
    const port = getEnv('REDIS_PORT') as number;
    const password = getEnv('REDIS_PASSWORD') as string;

    this.client = new Redis({
      host,
      port,
      password: password || undefined,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    this.client.on('error', (err) => {
      console.error('Redis Client Error:', err);
    });

    this.client.on('connect', () => {
      console.log('Redis Client Connected');
    });
  }

  async onModuleDestroy() {
    await this.client.quit();
  }

  getClient(): Redis {
    return this.client;
  }

  /**
   * Get a value from Redis
   * @param key - The key to get
   * @returns The value, or undefined if not found
   */
  async get<T = string>(key: string): Promise<T | undefined> {
    const value = await this.client.get(key);
    if (value === null) {
      return undefined;
    }
    try {
      // Try to parse as JSON for complex types
      return JSON.parse(value) as T;
    } catch {
      // If not JSON, return as string
      return value as T;
    }
  }

  /**
   * Set a value in Redis with optional TTL
   * @param key - The key to set
   * @param value - The value to set (will be JSON stringified if not a string)
   * @param ttlSeconds - Optional time to live in seconds
   */
  async set(
    key: string,
    value: string | number | boolean | object,
    ttlSeconds?: number,
  ): Promise<void> {
    const stringValue =
      typeof value === 'string' ? value : JSON.stringify(value);
    if (ttlSeconds) {
      await this.client.set(key, stringValue, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, stringValue);
    }
  }

  /**
   * Acquire a distributed lock using Redis SET with NX and EX options
   * @param key - The lock key
   * @param value - Unique value to identify the lock owner
   * @param ttlSeconds - Time to live in seconds (default: 10)
   * @returns true if lock was acquired, false otherwise
   */
  async acquireLock(
    key: string,
    value: string,
    ttlSeconds: number = 10,
  ): Promise<boolean> {
    const result = await this.client.set(key, value, 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  /**
   * Release a distributed lock
   * Uses Lua script to ensure atomicity - only deletes if value matches
   * @param key - The lock key
   * @param value - The value that was used when acquiring the lock
   * @returns true if lock was released, false otherwise
   */
  async releaseLock(key: string, value: string): Promise<boolean> {
    const luaScript = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    const result = await this.client.eval(luaScript, 1, key, value);
    return result === 1;
  }

  /**
   * Execute a function with a distributed lock
   * Automatically acquires and releases the lock
   * @param key - The lock key
   * @param fn - Function to execute while holding the lock
   * @param ttlSeconds - Lock TTL in seconds (default: 10)
   * @returns The result of the function
   */
  async withLock<T>(
    key: string,
    fn: () => Promise<T>,
    ttlSeconds: number = 10,
  ): Promise<T> {
    const lockValue = `${Date.now()}-${Math.random()}`;
    const lockKey = `lock:${key}`;

    try {
      // Try to acquire lock with retries
      const maxRetries = 10;
      const retryDelay = 100; // ms
      let acquired = false;

      for (let i = 0; i < maxRetries; i++) {
        acquired = await this.acquireLock(lockKey, lockValue, ttlSeconds);
        if (acquired) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
      }

      if (!acquired) {
        throw new Error(`Failed to acquire lock for key: ${key}`);
      }

      // Execute the function
      return await fn();
    } finally {
      // Always try to release the lock
      await this.releaseLock(lockKey, lockValue);
    }
  }
}

