import { callbackPath } from "./user-manager";

/** What the app remembers across the redirect to the identity provider. */
export interface SignInState {
  returnTo: string;
}

/** The path to come back to after signing in. */
export function currentPath(): string {
  const { pathname, search } = window.location;
  return pathname === callbackPath ? "/" : pathname + search;
}

export function returnPath(state: unknown): string {
  const returnTo = (state as Partial<SignInState> | undefined)?.returnTo;
  return returnTo ?? "/";
}
