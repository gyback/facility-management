import { TestIntl } from "@/test/intl";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Loading } from "./loading";

describe("Loading", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says that the service is waking up after a few seconds", () => {
    render(<Loading />, { wrapper: TestIntl });
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");

    act(() => {
      vi.advanceTimersByTime(3_900);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Waking up the service.");
  });
});
