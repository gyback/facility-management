import { en } from "./en";
import { sv } from "./sv";

export type MessageId = keyof typeof en;

/** A complete translation. A catalogue that misses a message does not compile (ADR-0021). */
export type Catalogue = Readonly<Record<MessageId, string>>;

declare global {
  // Lets react-intl check message ids at compile time.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace FormatjsIntl {
    interface Message {
      ids: MessageId;
    }
  }
}

const catalogues = { en, sv } as const satisfies Record<string, Catalogue>;

export type Language = keyof typeof catalogues;

export function isLanguage(value: string): value is Language {
  return Object.hasOwn(catalogues, value);
}

export const languages = Object.keys(catalogues).filter(isLanguage);

/** The region of the first of the browser's languages that names one, such as SE in sv-SE. */
function browserRegion(browserLanguages: readonly string[]): string | undefined {
  return browserLanguages
    .map((tag) => /^[a-z]{2,3}(?:-[a-z]{4})?-([a-z]{2}|\d{3})\b/i.exec(tag)?.[1])
    .find((region) => region !== undefined);
}

/**
 * The chosen language, or else the first of the browser's languages that has a catalogue.
 *
 * English gets the browser's region, because its dates and first day of the week differ a lot
 * between regions. The region is not that of the browser's English: a Swedish browser often lists
 * en-US after sv-SE, without anyone having asked for American dates.
 */
export function resolveLocale(
  browserLanguages: readonly string[],
  chosen: Language | null,
): { language: Language; locale: string; messages: Catalogue } {
  const languageOf = (tag: string) => tag.split("-")[0]?.toLowerCase() ?? "";
  const language = chosen ?? browserLanguages.map(languageOf).find(isLanguage) ?? "en";
  const messages = catalogues[language];

  if (language === "en") {
    const region = browserRegion(browserLanguages);
    return { language, locale: region === undefined ? "en" : `en-${region}`, messages };
  }
  const locale = browserLanguages.find((tag) => languageOf(tag) === language) ?? language;
  return { language, locale, messages };
}

export function isMessageId(id: string): id is MessageId {
  return Object.hasOwn(en, id);
}
