import { isInvitationLink } from "@/auth/invitation-token";
import { loadConfig } from "@/config/app-config";
import { LanguageProvider } from "@/i18n/language-provider";
import { ConfigErrorScreen } from "@/screens/config-error-screen";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./index.css";
import { createServices } from "./services";

async function start(): Promise<ReactNode> {
  try {
    return <App services={createServices(await loadConfig())} />;
  } catch (error) {
    console.error(error);
    return <ConfigErrorScreen />;
  }
}

// Opening another invitation link in the same tab changes only the fragment, which loads nothing.
window.addEventListener("hashchange", () => {
  if (isInvitationLink()) window.location.reload();
});

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root.");

const content = await start();
createRoot(root).render(
  <StrictMode>
    <LanguageProvider>{content}</LanguageProvider>
  </StrictMode>,
);
