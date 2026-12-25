/** What differs between environments (ADR-0021). None of it is secret. */
export interface AppConfig {
  apiBaseUrl: string;
  oidc: {
    authority: string;
    clientId: string;
    /** Space-separated, as in the OAuth `scope` parameter. */
    scopes: string;
  };
}

/** Reads /config.json from the app's own origin. Throws if it is missing or incomplete. */
export async function loadConfig(): Promise<AppConfig> {
  const response = await fetch(new URL("/config.json", window.location.origin), {
    cache: "no-cache",
  });
  if (!response.ok) {
    throw new Error(`/config.json answered ${response.status}.`);
  }
  return parseConfig(await response.json());
}

export function parseConfig(value: unknown): AppConfig {
  const oidc = property(value, "oidc");
  return {
    // Paths in the API client start with a slash.
    apiBaseUrl: text(value, "apiBaseUrl").replace(/\/+$/, ""),
    oidc: {
      authority: text(oidc, "authority"),
      clientId: text(oidc, "clientId"),
      scopes: text(oidc, "scopes"),
    },
  };
}

function property(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)[name]
    : undefined;
}

function text(value: unknown, name: string): string {
  const found = property(value, name);
  if (typeof found !== "string" || found.trim() === "") {
    throw new Error(`/config.json has no value for "${name}".`);
  }
  return found;
}
