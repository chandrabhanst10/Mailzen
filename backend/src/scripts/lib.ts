import { getEnv, type Env } from '../config/env.js';
import { connectDb, disconnectDb } from '../db/connect.js';

/** Runs a CLI script with a DB connection and a clean exit code. */
export async function runScript(fn: (env: Env) => Promise<void>): Promise<void> {
  let code = 0;
  try {
    const env = getEnv();
    await connectDb(env.MONGODB_URI);
    await fn(env);
  } catch (err: unknown) {
    console.error(err instanceof Error ? err.message : String(err));
    code = 1;
  } finally {
    await disconnectDb();
  }
  process.exit(code);
}
