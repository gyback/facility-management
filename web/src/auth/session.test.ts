import { NetworkError } from "@/api/api-error";
import { ErrorResponse, User, type UserManager } from "oidc-client-ts";
import { describe, expect, it, vi } from "vitest";
import { createSession } from "./session";

function user(accessToken: string, expiresIn: number, refreshToken?: string) {
  return new User({
    access_token: accessToken,
    token_type: "Bearer",
    profile: { sub: "astrid", iss: "", aud: "", exp: 0, iat: 0 },
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    ...(refreshToken !== undefined && { refresh_token: refreshToken }),
  });
}

function setup(
  current: User | null,
  renew: () => Promise<User | null> = () => Promise.resolve(null),
) {
  const signinSilent = vi.fn(renew);
  const removeUser = vi.fn(() => Promise.resolve());
  const userManager = { getUser: () => Promise.resolve(current), signinSilent, removeUser };
  return {
    session: createSession(userManager as unknown as UserManager),
    signinSilent,
    removeUser,
  };
}

describe("getAccessToken", () => {
  it("is null when nobody is signed in", async () => {
    await expect(setup(null).session.getAccessToken()).resolves.toBeNull();
  });

  it("returns a token that is still valid", async () => {
    const { session, signinSilent } = setup(user("old", 600, "refresh"));

    await expect(session.getAccessToken()).resolves.toBe("old");
    expect(signinSilent).not.toHaveBeenCalled();
  });

  it("renews an expired token once for requests at the same time", async () => {
    const { session, signinSilent } = setup(user("old", -10, "refresh"), () =>
      Promise.resolve(user("new", 600, "refresh-2")),
    );

    const tokens = await Promise.all([session.getAccessToken(), session.getAccessToken()]);

    expect(tokens).toEqual(["new", "new"]);
    expect(signinSilent).toHaveBeenCalledOnce();
  });

  it("ends the session when the refresh token is refused", async () => {
    const { session, removeUser } = setup(user("old", -10, "refresh"), () =>
      Promise.reject(new ErrorResponse({ error: "invalid_grant" })),
    );

    await expect(session.getAccessToken()).resolves.toBeNull();
    expect(removeUser).toHaveBeenCalledOnce();
  });

  it.each([new TypeError("Failed to fetch"), new ErrorResponse({ error: "server_error" })])(
    "keeps the session when the provider cannot be reached: $message",
    async (error) => {
      const { session, removeUser } = setup(user("old", -10, "refresh"), () =>
        Promise.reject(error),
      );

      await expect(session.getAccessToken()).rejects.toBeInstanceOf(NetworkError);
      expect(removeUser).not.toHaveBeenCalled();
    },
  );

  it("never renews without a refresh token, which would use an iframe", async () => {
    const expiring = setup(user("old", 10));
    await expect(expiring.session.getAccessToken()).resolves.toBe("old");
    expect(expiring.signinSilent).not.toHaveBeenCalled();

    const expired = setup(user("old", -10));
    await expect(expired.session.getAccessToken()).resolves.toBeNull();
    expect(expired.signinSilent).not.toHaveBeenCalled();
    expect(expired.removeUser).toHaveBeenCalledOnce();
  });
});
