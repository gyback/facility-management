import { ApiError, NetworkError } from "@/api/api-error";
import type { Problem, ValidationError, Warning } from "@/api/client";
import { intl } from "@/test/intl";
import { createIntl } from "react-intl";
import { describe, expect, it } from "vitest";
import { errorMessage, validationMessage, warningMessage } from "./api-messages";
import { resolveLocale, type MessageId } from "./catalogues";
import { en } from "./en";
import { sv } from "./sv";

describe("the catalogues", () => {
  // Every value that any message uses. A new one has to be added here.
  const values = {
    app: "Facility Management",
    arrival: "Sat, Jul 10, 2027",
    capacity: 12,
    date: "Jul 10, 2027, 2:30 PM",
    departure: "Mon, Jul 12, 2027",
    facility: "Lake Cabin",
    maximum: 100,
    maxLength: 4000,
    minimum: 1,
    name: "Bjorn",
    night: "Sat, Jul 10, 2027",
    nights: 2,
    owner: "Bjorn",
    page: "Your places",
    people: 4,
    role: "Owner",
    status: "Tentative",
    traceId: "trace-1",
  };

  const ids = Object.keys(en) as MessageId[];
  const swedish = createIntl({
    locale: "sv",
    messages: sv,
    onError: (error) => {
      throw error;
    },
  });

  it.each(ids)("formats %s", (id) => {
    expect(intl.formatMessage({ id }, values)).not.toBe("");
    expect(swedish.formatMessage({ id }, values)).not.toBe("");
  });

  // Formatting does not notice a value that a translation leaves out.
  it.each(ids)("uses the same values in every language: %s", (id) => {
    const used = (message: string) =>
      Object.keys(values).filter((name) => new RegExp(`\\{${name}[,}]`).test(message));
    expect(used(sv[id])).toEqual(used(en[id]));
  });
});

describe("resolveLocale", () => {
  it.each([
    [["en-GB", "sv-SE"], "en-GB", "en", en],
    [["de-DE", "en-US", "sv"], "en-DE", "en", en],
    [["sv-FI", "en-GB"], "sv-FI", "sv", sv],
    [["de-DE"], "en-DE", "en", en],
    [["de"], "en", "en", en],
    [[], "en", "en", en],
  ])("picks the first language with a catalogue: %j", (browser, locale, language, messages) => {
    expect(resolveLocale(browser, null)).toEqual({ language, locale, messages });
  });

  it.each([
    [["sv-SE", "sv", "en-US", "en"], "en-SE"],
    [["en", "sv-SE"], "en-SE"],
    [["zh-Hant-TW"], "en-TW"],
    [["es-419"], "en-419"],
    [["sv"], "en"],
  ])("gives English the browser's region: %j", (browser, locale) => {
    expect(resolveLocale(browser, "en")).toEqual({ language: "en", locale, messages: en });
  });

  it.each([
    [["en-US", "en-GB", "sv-SE"], "sv-SE"],
    [["en-US"], "sv"],
  ])("prefers the choice, with the browser's region for it: %j", (browser, locale) => {
    expect(resolveLocale(browser, "sv")).toEqual({ language: "sv", locale, messages: sv });
  });
});

describe("errorMessage", () => {
  const withCode = (status: number, code: string) =>
    new ApiError(status, { code, status } as Problem);

  it.each([
    [withCode(409, "stay-deleted"), "problems.stay-deleted"],
    [withCode(409, "from-a-newer-api"), "errors.conflict"],
    [withCode(404, "from-a-newer-api"), "errors.not-found"],
    [withCode(422, "from-a-newer-api"), "errors.rejected"],
    [new ApiError(503), "errors.unavailable"],
    [new ApiError(500), "errors.unexpected"],
    [new NetworkError(null), "errors.network"],
    [new Error("A bug"), "errors.unexpected"],
  ])("%s", (error, id) => {
    expect(errorMessage(intl, error)).toBe(en[id as MessageId]);
  });

  const overlap = (nights?: string[]) =>
    new ApiError(409, { code: "exclusive-stay-overlaps", status: 409, nights } as Problem);

  it.each([
    [["2027-07-10"], /share them: Sat, Jul 10, 2027\.$/],
    [
      ["2027-07-10", "2027-07-11", "2027-07-13"],
      /share them: Sat, Jul 10\s–\sSun, Jul 11, 2027 and Tue, Jul 13, 2027\.$/,
    ],
  ])("names the nights of an exclusive overlap: %j", (nights, text) => {
    expect(errorMessage(intl, overlap(nights))).toMatch(text);
  });

  it("has a message for an exclusive overlap without nights", () => {
    const text = en["problems.exclusive-stay-overlaps"];
    expect(errorMessage(intl, overlap())).toBe(text);
    expect(errorMessage(intl, overlap([]))).toBe(text);
  });
});

describe("validationMessage", () => {
  const message = "Server text";

  it("fills in the parameters", () => {
    expect(
      validationMessage(intl, { code: "too-long", message, parameters: { maxLength: 4000 } }),
    ).toBe("Use at most 4,000 characters.");
    expect(
      validationMessage(intl, {
        code: "out-of-range",
        message,
        parameters: { minimum: 1, maximum: 50 },
      }),
    ).toBe("Must be between 1 and 50.");
  });

  it("formats dates", () => {
    const parameters = { minimum: "2027-07-11", maximum: "2028-07-10" };
    expect(validationMessage(intl, { code: "date-out-of-range", message, parameters })).toBe(
      "Must be between Sun, Jul 11, 2027 and Mon, Jul 10, 2028.",
    );
  });

  it("never shows the server's text for an unknown code", () => {
    const error = { code: "from-a-newer-api", message, parameters: {} } as unknown;
    expect(validationMessage(intl, error as ValidationError)).toBe(en["errors.rejected"]);
  });
});

describe("warningMessage", () => {
  it.each([
    [["2027-07-10"], "1 night has more people than the 12 the place sleeps."],
    [["2027-07-10", "2027-07-11"], "2 nights have more people than the 12 the place sleeps."],
  ])("picks the plural form for %j", (nights, text) => {
    const warning = { code: "capacity-exceeded" as const, message: "", nights, capacity: 12 };
    expect(warningMessage(intl, warning)).toBe(text);
  });

  it("has a message for an unknown code, whatever else it carries", () => {
    const warning = { code: "from-a-newer-api", message: "Server text" } as unknown as Warning;
    expect(warningMessage(intl, warning)).toBe(en["unknown-warning"]);
  });
});
