import { en } from "@/i18n/en";
import type { ReactNode } from "react";
import { createIntl, IntlProvider } from "react-intl";

/** Fails the test on a missing value or a malformed message, which react-intl would only log. */
const onError = (error: Error) => {
  throw error;
};

export const intl = createIntl({ locale: "en", messages: en, onError });

export function TestIntl({ children }: { children: ReactNode }) {
  return (
    <IntlProvider locale="en" messages={en} onError={onError}>
      {children}
    </IntlProvider>
  );
}
