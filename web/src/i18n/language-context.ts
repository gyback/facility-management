import { createContext, use } from "react";
import type { Language } from "./catalogues";

interface LanguageContextValue {
  language: Language;
  chooseLanguage: (language: Language) => void;
}

export const LanguageContext = createContext<LanguageContextValue | null>(null);

export function useLanguage(): LanguageContextValue {
  const value = use(LanguageContext);
  if (!value) throw new Error("useLanguage needs a LanguageProvider around it.");
  return value;
}
