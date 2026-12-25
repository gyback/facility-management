import { invitationPath, readInvitationToken } from "./invitation-token";
import { callbackPath } from "./user-manager";

/** What the app remembers across the redirect to the identity provider. */
export interface SignInState {
  returnTo: string;
}

/**
 * The path to come back to after signing in. A failed sign-in ends on the callback, and signing out
 * on the start page: an invitation that is still waiting to be accepted goes before either.
 */
export function currentPath(): string {
  const { pathname, search } = window.location;
  if (pathname !== callbackPath && pathname !== "/") return pathname + search;
  return readInvitationToken() === null ? "/" : invitationPath;
}

export function returnPath(state: unknown): string {
  const returnTo = (state as Partial<SignInState> | undefined)?.returnTo;
  return returnTo ?? "/";
}
