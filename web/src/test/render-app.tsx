import { App } from "@/app";
import type { SignInState } from "@/auth/return-path";
import { createServices } from "@/services";
import { render } from "@testing-library/react";
import axe from "axe-core";
import { User } from "oidc-client-ts";
import { expect, vi } from "vitest";
import { TestIntl } from "./intl";
import { apiBaseUrl, authority } from "./server";

export function createUser(state?: SignInState) {
  return new User({
    access_token: "token",
    token_type: "Bearer",
    profile: { sub: "astrid", iss: authority, aud: "web", exp: 0, iat: 0 },
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    userState: state,
  });
}

/** The whole app at `path`, signed in unless told otherwise. */
export async function renderApp({ signedIn = true, path = "/" } = {}) {
  window.history.replaceState(null, "", path);
  const services = createServices({
    apiBaseUrl,
    oidc: { authority, clientId: "web", scopes: "openid" },
  });
  if (signedIn) {
    await services.userManager.storeUser(createUser());
  }
  // jsdom does not implement scrolling, which the router does after navigating.
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  const signIn = vi.spyOn(services.userManager, "signinRedirect").mockResolvedValue();
  const { container } = render(<App services={services} />, { wrapper: TestIntl });
  return { container, signIn };
}

export async function expectAccessible(container: Element) {
  // jsdom does no layout, so contrast cannot be measured here.
  const { violations } = await axe.run(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(violations).toEqual([]);
}
