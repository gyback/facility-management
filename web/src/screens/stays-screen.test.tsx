import { addDays, today } from "@/lib/plain-date";
import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, calendar, lakeCabin, problem, server, stay } from "@/test/server";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

const path = `/facilities/${lakeCabin.id}`;
const july = `${path}?from=2027-07-01&to=2027-08-01`;
const staysUrl = `${apiBaseUrl}/facilities/:facilityId/stays`;

/** Records the ranges that are asked for. */
function recordRanges() {
  const ranges: string[] = [];
  server.use(
    http.get(staysUrl, ({ request }) => {
      ranges.push(new URL(request.url).search);
      return HttpResponse.json(calendar(stay));
    }),
  );
  return ranges;
}

describe("StaysScreen", () => {
  it("lists the stays", async () => {
    server.use(
      http.get(staysUrl, () =>
        HttpResponse.json(
          calendar(stay, {
            ...stay,
            id: "stay-2",
            ownerDisplayName: "Cecilia",
            partySize: 1,
            status: "tentative",
            isExclusive: true,
            note: "Bringing the dog",
          }),
        ),
      ),
    );
    const { container } = await renderApp({ path: july });

    const first = (await screen.findByText("Bjorn")).closest("li");
    expect(first).toHaveTextContent("Sat, Jul 10, 2027 to Mon, Jul 12, 2027");
    expect(first).toHaveTextContent("4 people");
    expect(first).toHaveTextContent("Confirmed");
    expect(first).not.toHaveTextContent("Has the place to itself");
    const second = screen.getByText("Cecilia").closest("li");
    expect(second).toHaveTextContent("1 person");
    expect(second).toHaveTextContent("Tentative");
    expect(second).toHaveTextContent("Has the place to itself");
    expect(second).toHaveTextContent("Bringing the dog");
    await expectAccessible(container);
  });

  it("goes from a stay on the calendar to its details", async () => {
    // Within one week, so it has one bar.
    const midweek = { ...stay, arrival: "2027-07-13", departure: "2027-07-15" };
    server.use(http.get(staysUrl, () => HttpResponse.json(calendar(midweek))));
    await renderApp({ path: july });

    await userEvent.click(await screen.findByRole("button", { name: /^Bjorn/ }));

    expect(screen.getByText("Bjorn").closest("li")).toHaveFocus();
  });

  it("moves to the nights before and after", async () => {
    const ranges = recordRanges();
    await renderApp({ path: july });
    await screen.findByText("Bjorn");

    await userEvent.click(screen.getByRole("link", { name: "Later" }));
    await waitFor(() => {
      expect(ranges.at(-1)).toBe("?from=2027-08-01&to=2027-09-01");
    });
    await userEvent.click(screen.getByRole("link", { name: "Earlier" }));
    await waitFor(() => {
      expect(window.location.search).toBe("?from=2027-07-01&to=2027-08-01");
    });
  });

  it("says so when there are none", async () => {
    server.use(http.get(staysUrl, () => HttpResponse.json(calendar())));
    await renderApp({ path: july });

    expect(
      await screen.findByText("Nobody has planned a stay on these dates yet."),
    ).toBeInTheDocument();
  });

  it("has the facility's name in the title without the list of facilities", async () => {
    server.use(http.get(`${apiBaseUrl}/facilities`, () => problem(500, "internal-error")));
    await renderApp({ path: july });

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
    expect(document.title).toBe("Stays at Lake Cabin – Facility Management");
  });

  it("keeps the facility's name in the title when the range is refused", async () => {
    server.use(http.get(staysUrl, () => problem(400, "validation-failed", { errors: {} })));
    await renderApp({ path: july });

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
  });

  it("puts the default range in the address, so that it can be shared", async () => {
    const ranges = recordRanges();
    await renderApp({ path });

    await screen.findByText("Bjorn");
    const expected = `?from=${today()}&to=${addDays(today(), 42)}`;
    expect(window.location.search).toBe(expected);
    expect(new Set(ranges)).toEqual(new Set([expected]));
  });

  it("asks once for the range in the address, and again for another one", async () => {
    const ranges = recordRanges();
    await renderApp({ path: july });
    await screen.findByText("Bjorn");
    expect(screen.getByLabelText("From")).toHaveValue("2027-07-01");
    expect(ranges).toEqual(["?from=2027-07-01&to=2027-08-01"]);

    fireEvent.change(screen.getByLabelText("Until"), { target: { value: "2027-09-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Show" }));

    await waitFor(() => {
      expect(window.location.search).toBe("?from=2027-07-01&to=2027-09-01");
    });
    expect(ranges.at(-1)).toBe("?from=2027-07-01&to=2027-09-01");

    // The Back button also brings the fields back.
    window.history.back();
    await waitFor(() => {
      expect(screen.getByLabelText("Until")).toHaveValue("2027-08-01");
    });
  });

  it("does not ask for a range that ends before it starts", async () => {
    const ranges = recordRanges();
    await renderApp({ path: july });
    await screen.findByText("Bjorn");

    fireEvent.change(screen.getByLabelText("Until"), { target: { value: "2027-06-01" } });
    await userEvent.click(screen.getByRole("button", { name: "Show" }));

    expect(await screen.findByText("Must be later.")).toBeInTheDocument();
    expect(screen.getByLabelText("Until")).toHaveAccessibleDescription("Must be later.");
    expect(ranges).toHaveLength(1);

    // Changing the other date can also put it right.
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2027-05-01" } });
    await waitFor(() => {
      expect(screen.queryByText("Must be later.")).not.toBeInTheDocument();
    });
  });

  it("shows at the field why the API refused the range, every time", async () => {
    let requests = 0;
    server.use(
      http.get(staysUrl, () => {
        requests++;
        const parameters = { minimum: "2027-07-02", maximum: "2028-07-01" };
        return problem(400, "validation-failed", {
          errors: {
            to: [{ code: "date-out-of-range", message: "Server text", parameters }],
          },
        });
      }),
    );
    await renderApp({ path: `${path}?from=2027-07-01&to=2029-01-01` });
    const message = "Must be between Fri, Jul 2, 2027 and Sat, Jul 1, 2028.";

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Until")).toHaveAccessibleDescription(message);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/Server/)).not.toBeInTheDocument();
    // They would only lead to other ranges that are too long.
    expect(screen.queryByRole("link", { name: "Earlier" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Later" })).not.toBeInTheDocument();

    const before = requests;
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    await waitFor(() => {
      expect(requests).toBeGreaterThan(before);
    });
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("shows a problem, for example for a facility of someone else", async () => {
    server.use(http.get(staysUrl, () => problem(404, "not-found")));
    await renderApp({ path: "/facilities/0198c0de-0000-7000-8000-00000000dead" });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn’t find this. It may have been removed.");
    expect(screen.getByRole("heading", { name: "Stays" })).toBeInTheDocument();
  });

  it("says that the service is waking up during a cold start", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let answer: () => void = () => undefined;
      const started = new Promise<void>((resolve) => (answer = resolve));
      server.use(
        http.get(staysUrl, async () => {
          await started;
          await delay(0);
          return HttpResponse.json(calendar(stay));
        }),
      );
      await renderApp({ path: july });
      const main = await screen.findByRole("main");
      expect(await within(main).findByRole("status")).toHaveTextContent("Loading…");

      await vi.advanceTimersByTimeAsync(4_100);
      expect(await within(main).findByText(/^Waking up the service\./)).toBeInTheDocument();

      answer();
      expect(await screen.findByText("Bjorn")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
