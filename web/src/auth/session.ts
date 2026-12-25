import { NetworkError } from "@/api/api-error";
import { ErrorResponse, type UserManager } from "oidc-client-ts";

/** Renew this long before the token expires, so it does not expire on its way to the API. */
const RENEW_BEFORE_SECONDS = 60;

export interface Session {
  /** A token that is still valid, renewed first if needed. Null when nobody is signed in. */
  getAccessToken: () => Promise<string | null>;
  /** Forgets the tokens, which brings back the sign-in screen. */
  end: () => Promise<void>;
}

export function createSession(userManager: UserManager): Session {
  // Requests that find the token expired at the same time share one renewal: a provider that
  // rotates refresh tokens accepts each of them once.
  let renewal: Promise<string | null> | undefined;

  const end = () => userManager.removeUser();

  const renew = async (): Promise<string | null> => {
    try {
      const user = await userManager.signinSilent();
      return user?.access_token ?? null;
    } catch (error) {
      if (error instanceof ErrorResponse && !isTemporary(error)) {
        // The refresh token has expired or been revoked.
        await end();
        return null;
      }
      throw new NetworkError(error);
    }
  };

  return {
    end,
    getAccessToken: async () => {
      const user = await userManager.getUser();
      if (user === null) return null;
      if (user.expires_in === undefined || user.expires_in > RENEW_BEFORE_SECONDS) {
        return user.access_token;
      }
      if (user.refresh_token === undefined) {
        if (user.expires_in > 0) return user.access_token;
        await end();
        return null;
      }
      renewal ??= renew().finally(() => {
        renewal = undefined;
      });
      return renewal;
    },
  };
}

function isTemporary({ error }: ErrorResponse): boolean {
  return error === "temporarily_unavailable" || error === "server_error";
}
