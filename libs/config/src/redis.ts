export const REDIS_ENV_KEYS = [
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_PASSWORD',
] as const;

export const DEFAULT_REDIS_ENVS: Record<
  (typeof REDIS_ENV_KEYS)[number],
  string | number | boolean
> = {
  REDIS_HOST: 'localhost',
  REDIS_PORT: 6379,
  REDIS_PASSWORD: '',
};

export type IRedisEnvKeys = (typeof REDIS_ENV_KEYS)[number];

