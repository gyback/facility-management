import { isInvitationLink } from "@/auth/invitation-token";
import { loadConfig } from "@/config/app-config";
import { resolveLocale } from "@/i18n/catalogues";
import { ConfigErrorScreen } from "@/screens/config-error-screen";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { IntlProvider } from "react-intl";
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

const { locale, messages } = resolveLocale(navigator.languages);
document.documentElement.lang = locale;

const content = await start();
createRoot(root).render(
  <StrictMode>
    <IntlProvider locale={locale} defaultLocale="en" messages={messages}>
      {content}
    </IntlProvider>
  </StrictMode>,
);
