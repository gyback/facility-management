import { en } from "@/i18n/en";
import { LanguageProvider } from "@/i18n/language-provider";
import type { ReactNode } from "react";
import { createIntl } from "react-intl";

/** Fails the test on a missing value or a malformed message, which react-intl would only log. */
const onError = (error: Error) => {
  throw error;
};

export const intl = createIntl({ locale: "en", messages: en, onError });

export function TestIntl({ children }: { children: ReactNode }) {
  return <LanguageProvider onError={onError}>{children}</LanguageProvider>;
}
