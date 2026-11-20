/**
 * Runs once when a server instance starts, before it accepts requests.
 *
 * The environment is validated here so a misconfigured deployment fails at
 * boot with a readable list of problems (CLAUDE.md section 6), instead of
 * starting "ready" and failing on the first page view. The check lives in a
 * Node-only module because it calls process.exit.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./instrumentation-node');
  }
}
