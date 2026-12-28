import { isLanguage, type Language } from "./catalogues";

const storageKey = "language";

/** The language the user chose in this browser, or null to follow the browser's own (ADR-0021). */
export function readSavedLanguage(): Language | null {
  try {
    const saved = window.localStorage.getItem(storageKey);
    return saved !== null && isLanguage(saved) ? saved : null;
  } catch {
    // The browser can refuse access to the storage.
    return null;
  }
}

export function saveLanguage(language: Language): void {
  try {
    window.localStorage.setItem(storageKey, language);
  } catch {
    // The choice then lasts until the page is loaded again.
  }
}
