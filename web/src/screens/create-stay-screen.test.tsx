import type { components } from "@/api/client";
import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, calendar, lakeCabin, problem, server, stay } from "@/test/server";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

const path = `/facilities/${lakeCabin.id}/stays/new`;
const staysUrl = `${apiBaseUrl}/facilities/:facilityId/stays`;

/** Answers with each response in turn, the last one repeatedly, and records the requests. */
function answer(...responses: (() => Response | Promise<Response>)[]) {
  const requests: { body: unknown; key: string | null }[] = [];
  server.use(
    http.post(staysUrl, async ({ request }) => {
      requests.push({ body: await request.json(), key: request.headers.get("Idempotency-Key") });
      const next = responses.length > 1 ? responses.shift() : responses[0];
      return next ? next() : created();
    }),
  );
  return requests;
}

function created(...warnings: components["schemas"]["WarningResponse"][]) {
  return HttpResponse.json({ id: "stay-new", warnings }, { status: 201 });
}

async function fillIn({ arrival = "2028-03-01", departure = "2028-03-05", people = "4" } = {}) {
  fireEvent.change(await screen.findByLabelText("Arrival"), { target: { value: arrival } });
  fireEvent.change(screen.getByLabelText("Departure"), { target: { value: departure } });
  if (people) await userEvent.type(screen.getByLabelText("Number of people"), people);
}

const save = () => userEvent.click(screen.getByRole("button", { name: "Save stay" }));

describe("CreateStayScreen", () => {
  it("saves the stay and shows it in the list", async () => {
    const requests = answer(() => created());
    const ranges: string[] = [];
    server.use(
      http.get(staysUrl, ({ request }) => {
        ranges.push(new URL(request.url).search);
        return HttpResponse.json(calendar({ ...stay, ownerDisplayName: "Astrid" }));
      }),
    );
    const { container } = await renderApp({ path });
    await fillIn();
    expect(document.title).toBe("Add a stay – Facility Management");
    await expectAccessible(container);
    await userEvent.click(screen.getByRole("radio", { name: "Confirmed" }));
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.type(screen.getByLabelText("Note (optional)"), "Bringing the dog");
    await save();

    expect(await screen.findByText("Astrid")).toBeInTheDocument();
    expect(requests).toEqual([
      {
        body: {
          arrival: "2028-03-01",
          departure: "2028-03-05",
          partySize: 4,
          status: "confirmed",
          isExclusive: true,
          note: "Bringing the dog",
        },
        key: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      },
    ]);
    // The list starts at the new stay, which the default range would not reach.
    expect(ranges).toEqual(["?from=2028-03-01&to=2028-04-12"]);
  });

  it("says that the stay was saved, and which nights are over capacity", async () => {
    const nights = ["2028-03-01", "2028-03-02", "2028-03-04"];
    const requests = answer(() =>
      created({ code: "capacity-exceeded", message: "Server text", nights, capacity: 12 }),
    );
    const { container } = await renderApp({ path });
    await fillIn();
    await save();

    const heading = await screen.findByRole("heading", { name: "Your stay is saved" });
    expect(heading).toHaveFocus();
    expect(document.title).toBe("Your stay is saved – Facility Management");
    expect(
      screen.getByText("3 nights have more people than the 12 the place sleeps."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Wed, Mar 1\s–\sThu, Mar 2, 2028$/),
      "Sat, Mar 4, 2028",
    ]);
    expect(screen.queryByText("Server text")).not.toBeInTheDocument();
    expect(requests).toMatchObject([
      { body: { status: "tentative", isExclusive: false, note: null } },
    ]);
    await expectAccessible(container);

    await userEvent.click(screen.getByRole("link", { name: "See the stays" }));
    expect(await screen.findByText("Bjorn")).toBeInTheDocument();
    expect(window.location.search).toBe("?from=2028-03-01&to=2028-04-12");
  });

  it("asks for the stays again, even if they are fresh", async () => {
    let reads = 0;
    server.use(
      http.get(staysUrl, () => {
        reads++;
        return HttpResponse.json(calendar(stay));
      }),
    );
    answer(() => created());
    const list = `/facilities/${lakeCabin.id}?from=2028-03-01&to=2028-04-12`;
    await renderApp({ path: list });
    await userEvent.click(await screen.findByRole("link", { name: "Add a stay" }));
    await fillIn();
    expect(reads).toBe(1);
    await save();

    await waitFor(() => {
      expect(window.location.pathname + window.location.search).toBe(list);
      expect(reads).toBe(2);
    });
  });

  it("checks what the browser can see before it asks the API", async () => {
    const requests = answer(() => created());
    await renderApp({ path });
    await screen.findByLabelText("Arrival");
    await save();

    expect(await screen.findAllByText("This is required.")).toHaveLength(3);
    expect(screen.getByLabelText("Arrival")).toHaveFocus();

    await fillIn({ departure: "2028-03-01", people: "2.5" });
    await save();
    expect(screen.getByLabelText("Departure")).toHaveAccessibleDescription("Must be later.");
    expect(screen.getByLabelText("Number of people")).toHaveAccessibleDescription(
      "Use a whole number.",
    );
    expect(requests).toEqual([]);
  });

  it("shows the API's validation errors at their fields", async () => {
    const message = "Server text";
    answer(() =>
      problem(400, "validation-failed", {
        errors: {
          departure: [
            {
              code: "date-out-of-range",
              message,
              parameters: { minimum: "2028-03-02", maximum: "2029-03-02" },
            },
          ],
          partySize: [{ code: "out-of-range", message, parameters: { minimum: 1, maximum: 1000 } }],
          note: [{ code: "too-long", message, parameters: { maxLength: 1000 } }],
        },
      }),
    );
    await renderApp({ path });
    await fillIn();
    await save();

    await waitFor(() => {
      expect(screen.getByLabelText("Departure")).toHaveAccessibleDescription(
        "Must be between Thu, Mar 2, 2028 and Fri, Mar 2, 2029.",
      );
    });
    expect(screen.getByLabelText("Departure")).toHaveFocus();
    expect(screen.getByLabelText("Number of people")).toHaveAccessibleDescription(
      "Must be between 1 and 1,000.",
    );
    expect(screen.getByLabelText("Note (optional)")).toHaveAccessibleDescription(
      "Use at most 1,000 characters.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/Server/)).not.toBeInTheDocument();
  });

  it("shows a validation error on a property without its own message above the button", async () => {
    answer(() =>
      problem(400, "validation-failed", {
        errors: { isExclusive: [{ code: "required", message: "Server text", parameters: {} }] },
      }),
    );
    await renderApp({ path });
    await fillIn();
    await save();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Some of the details need to be corrected.",
    );
  });

  it("says which nights an exclusive overlap is about", async () => {
    answer(() => problem(409, "exclusive-stay-overlaps", { nights: ["2028-03-01", "2028-03-02"] }));
    await renderApp({ path });
    await fillIn();
    await save();

    await waitFor(() => {
      expect(screen.getByLabelText("Arrival")).toHaveAccessibleDescription(
        /share them: Wed, Mar 1\s–\sThu, Mar 2, 2028\.$/,
      );
    });
  });

  it("shows an exclusive overlap at the dates, and saves other dates under a new key", async () => {
    const requests = answer(
      () => problem(409, "exclusive-stay-overlaps"),
      () => created(),
    );
    await renderApp({ path });
    await fillIn();
    await save();

    await waitFor(() => {
      expect(screen.getByLabelText("Arrival")).toHaveAccessibleDescription(
        /one of the two has the place to itself/,
      );
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await fillIn({ arrival: "2028-03-05", departure: "2028-03-08", people: "" });
    await save();
    expect(await screen.findByText("Bjorn")).toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(requests[1]?.key).not.toBe(requests[0]?.key);
  });

  it.each([
    [
      "the departure",
      () =>
        fireEvent.change(screen.getByLabelText("Departure"), { target: { value: "2028-03-03" } }),
    ],
    ["whether the stay is exclusive", () => userEvent.click(screen.getByRole("checkbox"))],
  ])("clears an exclusive overlap after a change of %s", async (_name, change) => {
    answer(() => problem(409, "exclusive-stay-overlaps"));
    await renderApp({ path });
    await fillIn();
    await save();
    await waitFor(() => {
      expect(screen.getByLabelText("Arrival")).toBeInvalid();
    });

    await change();
    await waitFor(() => {
      expect(screen.getByLabelText("Arrival")).toBeValid();
    });
  });

  it("shows another problem above the button, and tries again with the same key", async () => {
    const requests = answer(
      () => problem(500, "internal-error"),
      () => created(),
    );
    await renderApp({ path });
    await fillIn();
    await save();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong on our side.");
    expect(alert).toHaveTextContent("Reference: trace-1");
    expect(alert).not.toHaveTextContent("Server");

    await save();
    expect(await screen.findByText("Bjorn")).toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
  });

  it("says that the service is waking up when saving takes long", async () => {
    let respond: () => void = () => undefined;
    const started = new Promise<void>((resolve) => (respond = resolve));
    answer(async () => {
      await started;
      return created();
    });
    await renderApp({ path });
    await fillIn();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fireEvent.click(screen.getByRole("button", { name: "Save stay" }));
      expect(await screen.findByRole("status")).toHaveTextContent("Saving…");
      expect(screen.getByRole("button", { name: "Save stay" })).toBeDisabled();
      expect(screen.queryByRole("link", { name: "Cancel" })).not.toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(4_100);
      expect(await screen.findByText(/^Waking up the service\./)).toBeInTheDocument();

      respond();
      expect(await screen.findByText("Bjorn")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
