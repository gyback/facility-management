import { intl } from "@/test/intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  formatPlainDate,
  formatPlainDateRange,
  isPlainDate,
  today,
  toRanges,
} from "./plain-date";

afterEach(() => {
  vi.useRealTimers();
});

describe("isPlainDate", () => {
  it.each(["2027-07-10", "2028-02-29", "0001-01-01"])("accepts %s", (value) => {
    expect(isPlainDate(value)).toBe(true);
  });

  it.each(["2027-02-29", "2027-13-01", "2027-7-1", "12027-01-01", "tomorrow", "", 2027, undefined])(
    "rejects %s",
    (value) => {
      expect(isPlainDate(value)).toBe(false);
    },
  );
});

describe("today", () => {
  it.each([new Date(2027, 6, 10, 0, 5), new Date(2027, 6, 10, 23, 55)])(
    "is the local date at %s",
    (now) => {
      vi.useFakeTimers({ now });
      expect(today()).toBe("2027-07-10");
    },
  );
});

describe("addDays", () => {
  it.each([
    ["2027-12-31", 1, "2028-01-01"],
    ["2028-02-28", 2, "2028-03-01"],
    // The clocks change in Europe on this night.
    ["2027-03-27", 2, "2027-03-29"],
    ["2027-07-10", -10, "2027-06-30"],
  ])("%s and %i days is %s", (date, days, result) => {
    expect(addDays(date, days)).toBe(result);
  });
});

describe("toRanges", () => {
  it("joins the nights that follow each other", () => {
    expect(toRanges(["2027-07-30", "2027-07-31", "2027-08-01", "2027-08-05"])).toEqual([
      { first: "2027-07-30", last: "2027-08-01" },
      { first: "2027-08-05", last: "2027-08-05" },
    ]);
    expect(toRanges([])).toEqual([]);
  });
});

describe("formatting", () => {
  it("shows the same day in every time zone", () => {
    expect(formatPlainDate(intl, "2027-07-10")).toBe("Sat, Jul 10, 2027");
  });

  it("shows a range, and a single date as itself", () => {
    expect(formatPlainDateRange(intl, "2027-07-10", "2027-07-12")).toMatch(
      /^Sat, Jul 10\s–\sMon, Jul 12, 2027$/,
    );
    expect(formatPlainDateRange(intl, "2027-07-10", "2027-07-10")).toBe("Sat, Jul 10, 2027");
  });
});
