import { parseServerEnv } from './lib/env-schema';

/**
 * Node-only startup check, loaded from instrumentation.ts. Exits rather than
 * serving with a broken configuration: a half-configured school site is worse
 * than one that refuses to start with a clear message.
 */
try {
  parseServerEnv();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
