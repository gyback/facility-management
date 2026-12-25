/**
 * The route of an invitation link, `/invitations/accept#token=...` (ADR-0021). The token is a
 * secret: never log it, and never put it in an error or in a URL that is sent to a server.
 */
export const invitationPath = "/invitations/accept";

const storageKey = "invitation-token";

function tokenInAddress(): string | null {
  const { pathname, hash } = window.location;
  if (pathname !== invitationPath) return null;
  return new URLSearchParams(hash.slice(1)).get("token");
}

/** Whether the address bar holds an invitation link that has not been captured yet. */
export function isInvitationLink(): boolean {
  return tokenInAddress() !== null;
}

/**
 * Moves the token of an invitation link from the address bar to session storage, where it survives
 * signing in. Call it before anything else reads the address, such as the router.
 */
export function captureInvitationToken(): void {
  const token = tokenInAddress();
  if (token === null) return;
  window.sessionStorage.setItem(storageKey, token);
  window.history.replaceState(window.history.state, "", invitationPath + window.location.search);
}

/** The token of the invitation that is waiting to be accepted. */
export function readInvitationToken(): string | null {
  const token = window.sessionStorage.getItem(storageKey);
  return token?.trim() ? token : null;
}

/** Call it once the invitation is accepted or rejected. */
export function forgetInvitationToken(): void {
  window.sessionStorage.removeItem(storageKey);
}
