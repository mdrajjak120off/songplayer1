/**
 * Lightweight client-side popup & unexpected redirect guard.
 * Blocks unexpected `window.open` popups triggered from inside the web app view
 * while still allowing deliberate user taps such as "Open on YouTube".
 */

let deliberateAllowUntil = 0;

/**
 * Temporarily authorizes a single deliberate external navigation initiated by the user.
 */
export function allowDeliberateExternalNavigation(): void {
  deliberateAllowUntil = Date.now() + 1200;
}

/**
 * Installs a reversible `window.open` guard. Returns a cleanup function.
 */
export function installPopupGuard(): () => void {
  const originalOpen = window.open.bind(window);

  window.open = function guardedWindowOpen(
    url?: string | URL,
    target?: string,
    features?: string
  ): Window | null {
    if (Date.now() <= deliberateAllowUntil) {
      deliberateAllowUntil = 0;
      return originalOpen(url, target, features);
    }
    // Block unsolicited popups or redirect tabs quietly
    return null;
  };

  return () => {
    window.open = originalOpen;
  };
}
