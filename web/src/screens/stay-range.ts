import { addDays, isPlainDate, today, type PlainDate } from "@/lib/plain-date";

/** The nights a facility's stays are shown for, as the API takes them: `to` is not included. */
export interface StayRange {
  from: PlainDate;
  to: PlainDate;
}

const DEFAULT_NIGHTS = 42;

/**
 * Reads the range from the URL. A date that is missing or malformed gets a default, and the router
 * writes the result back to the address bar, so a copied link always holds the dates on screen.
 * Whether the dates make a valid range is for the API to say.
 */
export function stayRangeFrom(search: { from?: unknown; to?: unknown }): StayRange {
  const from = isPlainDate(search.from) ? search.from : undefined;
  const to = isPlainDate(search.to) ? search.to : undefined;

  if (from === undefined && to !== undefined && to <= today()) {
    return { from: addDays(to, -DEFAULT_NIGHTS), to };
  }
  const first = from ?? today();
  return { from: first, to: to ?? addDays(first, DEFAULT_NIGHTS) };
}
