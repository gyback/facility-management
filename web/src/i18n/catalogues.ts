import { en } from "./en";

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

const catalogues: Readonly<Record<string, Catalogue>> = { en };

/**
 * The first of the browser's languages that has a catalogue. The whole tag is kept as the locale,
 * so British and American English get their own date formats.
 */
export function resolveLocale(languages: readonly string[]): {
  locale: string;
  messages: Catalogue;
} {
  for (const locale of languages) {
    const messages = catalogues[locale.split("-")[0]?.toLowerCase() ?? ""];
    if (messages) return { locale, messages };
  }
  return { locale: "en", messages: en };
}

export function isMessageId(id: string): id is MessageId {
  return Object.hasOwn(en, id);
}
