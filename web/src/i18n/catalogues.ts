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

/**
 * The chosen language, or else the first of the browser's languages that has a catalogue. The
 * browser's whole tag is kept as the locale, so British and American English get their own date
 * formats.
 */
export function resolveLocale(
  browserLanguages: readonly string[],
  chosen: Language | null,
): { language: Language; locale: string; messages: Catalogue } {
  for (const locale of browserLanguages) {
    const language = locale.split("-")[0]?.toLowerCase() ?? "";
    if (isLanguage(language) && (chosen === null || language === chosen)) {
      return { language, locale, messages: catalogues[language] };
    }
  }
  const language = chosen ?? "en";
  return { language, locale: language, messages: catalogues[language] };
}

export function isMessageId(id: string): id is MessageId {
  return Object.hasOwn(en, id);
}
