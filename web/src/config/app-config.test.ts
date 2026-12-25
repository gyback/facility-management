import { server } from "@/test/server";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { loadConfig, parseConfig } from "./app-config";

const config = {
  apiBaseUrl: "https://api.example.com",
  oidc: { authority: "https://login.example.com", clientId: "web", scopes: "openid profile" },
};

describe("loadConfig", () => {
  it("reads /config.json from the app's own origin", async () => {
    server.use(http.get("http://localhost:5173/config.json", () => HttpResponse.json(config)));

    await expect(loadConfig()).resolves.toEqual(config);
  });

  it("fails when the file is missing", async () => {
    server.use(
      http.get("http://localhost:5173/config.json", () => new HttpResponse(null, { status: 404 })),
    );

    await expect(loadConfig()).rejects.toThrow("404");
  });
});

describe("parseConfig", () => {
  it("drops a trailing slash from the API's address", () => {
    expect(parseConfig({ ...config, apiBaseUrl: "https://api.example.com/" })).toEqual(config);
  });

  it.each([
    ["apiBaseUrl", { ...config, apiBaseUrl: undefined }],
    ["clientId", { ...config, oidc: { ...config.oidc, clientId: " " } }],
    ["authority", { apiBaseUrl: config.apiBaseUrl }],
    ["apiBaseUrl", null],
  ])("names the missing value: %s", (name, value) => {
    expect(() => parseConfig(value)).toThrow(`"${name}"`);
  });
});
