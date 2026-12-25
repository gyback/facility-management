import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stayRangeFrom } from "./stay-range";

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 6, 1, 12) });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("stayRangeFrom", () => {
  it.each([
    ["the next six weeks by default", {}, "2027-07-01", "2027-08-12"],
    ["both dates", { from: "2027-09-01", to: "2027-09-08" }, "2027-09-01", "2027-09-08"],
    ["six weeks from a date", { from: "2027-09-01" }, "2027-09-01", "2027-10-13"],
    ["from today until a date", { to: "2027-07-08" }, "2027-07-01", "2027-07-08"],
    ["six weeks until a date in the past", { to: "2027-06-01" }, "2027-04-20", "2027-06-01"],
    ["no malformed dates", { from: "2027-02-31", to: 5 }, "2027-07-01", "2027-08-12"],
    // The API refuses it, and the screen says why.
    [
      "a range that is the wrong way round",
      { from: "2027-09-08", to: "2027-09-01" },
      "2027-09-08",
      "2027-09-01",
    ],
  ])("reads %s", (_name, search, from, to) => {
    expect(stayRangeFrom(search)).toEqual({ from, to });
  });
});
