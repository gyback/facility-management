import type { IntlShape } from "react-intl";

/**
 * A date without a time, such as a night, as the API sends it: `yyyy-MM-dd`. It is never kept as
 * a `Date`, which would tie it to a time zone (ADR-0021). As strings, plain dates sort in order.
 */
export type PlainDate = string;

export function isPlainDate(value: unknown): value is PlainDate {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  // A day that does not exist, such as 31 February, is invalid or rolls over to another one.
  return !Number.isNaN(date.getTime()) && fromUtc(date) === value;
}

/** The date where the user is. */
export function today(): PlainDate {
  const now = new Date();
  return fromUtc(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function addDays(date: PlainDate, days: number): PlainDate {
  const result = toUtc(date);
  result.setUTCDate(result.getUTCDate() + days);
  return fromUtc(result);
}

/** Joins the dates that follow each other into ranges. The dates must be in order. */
export function toRanges(dates: readonly PlainDate[]): { first: PlainDate; last: PlainDate }[] {
  const ranges: { first: PlainDate; last: PlainDate }[] = [];
  for (const date of dates) {
    const current = ranges.at(-1);
    if (current && addDays(current.last, 1) === date) {
      current.last = date;
    } else {
      ranges.push({ first: date, last: date });
    }
  }
  return ranges;
}

const format = {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
} as const;

export function formatPlainDate(intl: IntlShape, date: PlainDate): string {
  return intl.formatDate(toUtc(date), format);
}

export function formatPlainDateRange(intl: IntlShape, first: PlainDate, last: PlainDate): string {
  return first === last
    ? formatPlainDate(intl, first)
    : intl.formatDateTimeRange(toUtc(first), toUtc(last), format);
}

// Midnight UTC is only a way to calculate and format. It never leaves this file.
function toUtc(date: PlainDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(date: Date): PlainDate {
  return date.toISOString().slice(0, 10);
}
