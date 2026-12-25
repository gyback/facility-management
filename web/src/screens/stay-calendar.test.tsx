import { addDays, today } from "@/lib/plain-date";
import { createAppRouter } from "@/router";
import { createServices } from "@/services";
import { TestIntl } from "@/test/intl";
import { expectAccessible } from "@/test/render-app";
import { apiBaseUrl, authority, calendar, stay } from "@/test/server";
import { createMemoryHistory, RouterContextProvider } from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { StayCalendar } from "./stay-calendar";

// 1 July 2027 is a Thursday, and weeks start on Sunday in the test's locale.
const july = { from: "2027-07-01", to: "2027-08-01" };

/** The links need a router, but no screen. */
function Wrapper({ children }: { children: ReactNode }) {
  const { api, queryClient } = createServices({
    apiBaseUrl,
    oidc: { authority, clientId: "web", scopes: "openid" },
  });
  const router = createAppRouter({ api, queryClient }, createMemoryHistory());
  return (
    <TestIntl>
      <RouterContextProvider router={router}>{children}</RouterContextProvider>
    </TestIntl>
  );
}

function renderCalendar(props: Partial<ComponentProps<typeof StayCalendar>> = {}) {
  const { container } = render(<StayCalendar range={july} calendar={calendar(stay)} {...props} />, {
    wrapper: Wrapper,
  });
  return { container };
}

const night = (text: RegExp) => screen.getByText(text).closest("li");

describe("StayCalendar", () => {
  it("has every night of the range, and no other, under its weekday", () => {
    renderCalendar({ calendar: calendar() });

    const weeks = screen.getAllByRole("list", { name: /^Nights from/ });
    expect(weeks.map((week) => within(week).getAllByRole("listitem").length)).toEqual([
      3, 7, 7, 7, 7,
    ]);
    expect(night(/^Thu, Jul 1, 2027: nobody$/)).toHaveStyle({ gridColumn: "5" });
    expect(night(/^Sat, Jul 31, 2027: nobody$/)).toHaveStyle({ gridColumn: "7" });
  });

  it("draws a stay over its nights, without the day of departure", () => {
    // Sunday to Tuesday: the nights of Sunday and Monday.
    renderCalendar({
      calendar: calendar({ ...stay, arrival: "2027-07-11", departure: "2027-07-13" }),
    });

    const bar = screen.getByRole("link", { name: /^Bjorn \(4\), Confirmed, Sun, Jul 11/ });
    expect(bar.closest("li")).toHaveStyle({ gridColumn: "1 / 3" });
  });

  it("splits a stay at the end of a week, and cuts it off at the ends of the range", () => {
    renderCalendar({
      range: { from: "2027-07-08", to: "2027-07-14" },
      calendar: calendar({ ...stay, arrival: "2027-07-01", departure: "2027-07-20" }),
    });

    const bars = screen.getAllByRole("link", { name: /^Bjorn/ });
    expect(bars.map((bar) => bar.closest("li")?.style.gridColumn)).toEqual(["5 / 8", "1 / 4"]);
  });

  it("shows overlapping stays together, and says which are tentative or exclusive", async () => {
    const { container } = renderCalendar({
      calendar: calendar(
        stay,
        {
          ...stay,
          id: "stay-2",
          ownerDisplayName: "Cecilia",
          departure: "2027-07-11",
          status: "tentative",
        },
        {
          ...stay,
          id: "stay-3",
          ownerDisplayName: "David",
          arrival: "2027-07-20",
          departure: "2027-07-21",
          isExclusive: true,
        },
      ),
    });

    const tentative = screen.getByRole("link", { name: /^Cecilia \(4\), Tentative/ });
    expect(tentative).toHaveClass("border-dashed");
    expect(screen.getAllByRole("link", { name: /^Bjorn/ })[0]).not.toHaveClass("border-dashed");
    expect(screen.getByRole("link", { name: /^David .* has the place to itself/ })).toBeVisible();
    await expectAccessible(container);

    expect(tentative).toHaveAttribute("href", "/stays/stay-2");
  });

  it("points out the nights over capacity, but not a night that is just full", async () => {
    const { container } = renderCalendar({
      calendar: {
        ...calendar(stay),
        nights: [
          { night: "2027-07-09", people: 12 },
          { night: "2027-07-10", people: 13 },
          { night: "2027-07-11", people: 15 },
        ],
      },
    });

    const summary = "2 nights have more people than the 12 the place sleeps.";
    expect(screen.getByText(summary)).toBeInTheDocument();
    expect(screen.getByText(/^Sat, Jul 10\s–\sSun, Jul 11, 2027$/)).toBeInTheDocument();
    expect(night(/^Fri, Jul 9, 2027: 12 people$/)).not.toHaveClass("bg-warning-muted");
    expect(night(/^Sat, Jul 10, 2027: 13 people, more than the 12 the place sleeps$/)).toHaveClass(
      "bg-warning-muted",
    );
    await expectAccessible(container);
  });

  it("marks today", () => {
    renderCalendar({ range: { from: today(), to: addDays(today(), 3) }, calendar: calendar() });

    const current = screen.getAllByRole("listitem", { current: "date" });
    expect(current).toHaveLength(1);
  });
});
