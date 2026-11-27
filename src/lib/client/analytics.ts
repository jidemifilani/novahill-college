/**
 * Goal events for the optional, cookieless analytics (recommendation 47).
 * A no-op when analytics is off or blocked. Never pass personal data here:
 * only coarse properties such as a class level or a message topic.
 */

type Plausible = (event: string, options?: { props?: Record<string, string> }) => void;

export const trackGoal = (event: string, props?: Record<string, string>): void => {
  const plausible = (window as Window & { plausible?: Plausible }).plausible;
  try {
    plausible?.(event, props ? { props } : undefined);
  } catch {
    // Analytics must never break a form.
  }
};
