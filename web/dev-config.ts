import type { Connect, Plugin } from "vite";
import { loadEnv } from "vite";

// The same variable names as the web image (ADR-0021). The defaults match an API started from the
// IDE and the mock OIDC server from Docker Compose. Override them in web/.env.local.
const defaults = {
  WEB_API_BASE_URL: "http://localhost:5102",
  WEB_OIDC_AUTHORITY: "http://localhost:8080/default",
  WEB_OIDC_CLIENT_ID: "facility-management-web",
  WEB_OIDC_SCOPES: "openid profile offline_access",
};

/**
 * Serves /config.json from the dev and preview servers. It is not a file in public/, because
 * nothing environment-specific may end up in the build.
 */
export function devConfig(): Plugin {
  let body = "";

  const serve: Connect.NextHandleFunction = (_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-cache");
    response.end(body);
  };

  return {
    name: "dev-config",
    configResolved({ mode, root }) {
      const env = { ...defaults, ...loadEnv(mode, root, "WEB_") };
      body = JSON.stringify({
        apiBaseUrl: env.WEB_API_BASE_URL,
        oidc: {
          authority: env.WEB_OIDC_AUTHORITY,
          clientId: env.WEB_OIDC_CLIENT_ID,
          scopes: env.WEB_OIDC_SCOPES,
        },
      });
    },
    configureServer(server) {
      server.middlewares.use("/config.json", serve);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/config.json", serve);
    },
  };
}
