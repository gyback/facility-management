import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { devConfig } from "./dev-config.ts";

// The API allows exactly this origin in development (Cors:AllowedOrigins), so never fall back to
// another port.
const server = { port: 5173, strictPort: true };

export default defineConfig({
  plugins: [react(), tailwindcss(), devConfig()],
  resolve: { tsconfigPaths: true },
  server,
  preview: server,
  test: {
    // The tests in e2e/ are for Playwright.
    dir: "src",
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost:5173/" } },
    setupFiles: ["src/test/setup.ts"],
    restoreMocks: true,
  },
});
