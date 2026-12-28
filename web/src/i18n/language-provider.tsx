import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { IntlProvider } from "react-intl";
import { resolveLocale, type Language } from "./catalogues";
import { LanguageContext } from "./language-context";
import { readSavedLanguage, saveLanguage } from "./saved-language";

interface LanguageProviderProps {
  children: ReactNode;
  /** What to do about a broken message. react-intl logs it by default. */
  onError?: ComponentProps<typeof IntlProvider>["onError"];
}

/** Everything inside it is in the language the user chose, or else in the browser's (ADR-0021). */
export function LanguageProvider({ children, onError }: LanguageProviderProps) {
  const [chosen, setChosen] = useState(readSavedLanguage);
  const { language, locale, messages } = resolveLocale(navigator.languages, chosen);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const chooseLanguage = (next: Language) => {
    saveLanguage(next);
    setChosen(next);
  };

  return (
    <LanguageContext value={{ language, chooseLanguage }}>
      <IntlProvider
        locale={locale}
        defaultLocale="en"
        messages={messages}
        {...(onError && { onError })}
      >
        {children}
      </IntlProvider>
    </LanguageContext>
  );
}
