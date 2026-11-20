import type { Instrumentation } from 'next';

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

/**
 * Every error thrown while rendering a page, a route handler or a server
 * action reaches this hook (recommendation 9). API routes catch their own
 * errors in withApi and report them there, so they are not reported twice.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { reportError } = await import('./lib/monitoring/error-reporter');
  const digest =
    typeof error === 'object' && error && 'digest' in error ? String(error.digest) : undefined;
  await reportError(error, {
    path: request.path,
    method: request.method,
    kind: `${context.routerKind} ${context.routeType}`,
    digest,
  });
};
