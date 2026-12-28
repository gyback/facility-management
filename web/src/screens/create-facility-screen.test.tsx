import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, calendar, lakeCabin, problem, registeredUser, server } from "@/test/server";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

const path = "/facilities/new";
const url = `${apiBaseUrl}/facilities`;
const beachHouse = {
  ...lakeCabin,
  id: "0198c0de-0000-7000-8000-000000000009",
  name: "Beach House",
  capacity: 6,
  role: "administrator",
};

function allowCreating(canCreateFacilities = true) {
  server.use(
    http.get(`${apiBaseUrl}/users/me`, () =>
      HttpResponse.json({ ...registeredUser, canCreateFacilities }),
    ),
  );
}

/** Answers with each response in turn, and records the requests. */
function answer(...responses: (() => Response)[]) {
  const requests: { body: unknown; key: string | null }[] = [];
  server.use(
    http.post(url, async ({ request }) => {
      requests.push({ body: await request.json(), key: request.headers.get("Idempotency-Key") });
      return responses.shift()?.();
    }),
  );
  return requests;
}

const created = () => HttpResponse.json({ id: beachHouse.id, warnings: [] }, { status: 201 });

async function fillIn() {
  await userEvent.type(await screen.findByLabelText("Name"), " Beach House ");
  await userEvent.type(screen.getByLabelText("How many people it sleeps"), "6");
}
const save = () => userEvent.click(screen.getByRole("button", { name: "Save place" }));

describe("CreateFacilityScreen", () => {
  it("is reached from the only facility, and opens the new one", async () => {
    allowCreating();
    const requests = answer(() => {
      server.use(
        http.get(url, () => HttpResponse.json([lakeCabin, beachHouse])),
        http.get(`${url}/${beachHouse.id}/stays`, () =>
          HttpResponse.json({
            ...calendar(),
            facilityId: beachHouse.id,
            facilityName: beachHouse.name,
            capacity: beachHouse.capacity,
          }),
        ),
      );
      return created();
    });
    const { container } = await renderApp();
    await userEvent.click(await screen.findByRole("link", { name: "Add a place" }));
    await fillIn();
    expect(window.location.pathname).toBe(path);
    expect(document.title).toBe("Add a place – Facility Management");
    await expectAccessible(container);
    await save();

    expect(
      await screen.findByRole("heading", { name: "Stays at Beach House" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/facilities/${beachHouse.id}`);
    expect(requests).toEqual([
      {
        body: { name: "Beach House", capacity: 6 },
        key: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      },
    ]);

    // With more than one place, the link is in the list instead.
    await userEvent.click(await screen.findByRole("link", { name: "All your places" }));
    await screen.findByRole("heading", { name: "Your places" });
    expect(screen.getByRole("link", { name: "Add a place" })).toHaveAttribute("href", path);
  });

  it("does not go by the old list of places while the new one loads", async () => {
    allowCreating();
    let answerList: (() => void) | undefined;
    const listAnswered = new Promise<void>((resolve) => {
      answerList = resolve;
    });
    answer(() => {
      server.use(
        http.get(url, async () => {
          await listAnswered;
          return HttpResponse.json([lakeCabin, beachHouse]);
        }),
      );
      return created();
    });
    await renderApp();
    await userEvent.click(await screen.findByRole("link", { name: "Add a place" }));
    await fillIn();
    await save();
    await waitFor(() => {
      expect(window.location.pathname).toBe(`/facilities/${beachHouse.id}`);
    });

    // The old list has one place, which this would open.
    await userEvent.click(screen.getByRole("link", { name: "Facility Management" }));
    expect(await screen.findByText("Loading…")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/facilities");
    answerList?.();
    expect(await screen.findByRole("link", { name: /Beach House/ })).toBeInTheDocument();
  });

  it("can be reached without any facility", async () => {
    allowCreating();
    server.use(http.get(url, () => HttpResponse.json([])));
    await renderApp();
    expect(await screen.findByRole("link", { name: "Add a place" })).toBeInTheDocument();
  });

  it.each([
    ["one facility", [lakeCabin], "Stays at Lake Cabin"],
    ["more facilities", [lakeCabin, beachHouse], "Your places"],
  ])("hides the link from others with %s", async (_name, facilities, heading) => {
    server.use(http.get(url, () => HttpResponse.json(facilities)));
    await renderApp();
    await screen.findByRole("heading", { name: heading });
    expect(screen.queryByRole("link", { name: "Add a place" })).not.toBeInTheDocument();
  });

  it("has no form for others who open the address", async () => {
    const { container } = await renderApp({ path });
    expect(await screen.findByRole("heading", { name: "You can’t add a place" })).toHaveFocus();
    expect(document.title).toBe("You can’t add a place – Facility Management");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await expectAccessible(container);
  });

  it("follows the API when the right has been taken away", async () => {
    allowCreating();
    answer(() => {
      allowCreating(false);
      return problem(403, "forbidden");
    });
    await renderApp({ path });
    await fillIn();
    await save();
    expect(await screen.findByRole("heading", { name: "You can’t add a place" })).toHaveFocus();
  });

  it("shows a refusal while the user still has the right", async () => {
    allowCreating();
    answer(() => problem(403, "forbidden"));
    await renderApp({ path });
    await fillIn();
    await save();
    expect(await screen.findByRole("alert")).toHaveTextContent("You’re not allowed to do this.");
  });

  it("checks what the browser can see before it asks the API", async () => {
    allowCreating();
    const requests = answer();
    await renderApp({ path });
    await screen.findByLabelText("Name");
    await save();
    expect(await screen.findAllByText("This is required.")).toHaveLength(2);
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(requests).toEqual([]);
  });

  it("shows the API's validation errors at their fields", async () => {
    allowCreating();
    const message = "Server text";
    answer(() =>
      problem(400, "validation-failed", {
        errors: {
          name: [{ code: "too-long", message, parameters: { maxLength: 200 } }],
          capacity: [{ code: "out-of-range", message, parameters: { minimum: 1, maximum: 1000 } }],
        },
      }),
    );
    await renderApp({ path });
    await fillIn();
    await save();
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(
        "Use at most 200 characters.",
      );
    });
    expect(screen.getByLabelText("How many people it sleeps")).toHaveAccessibleDescription(
      "Must be between 1 and 1,000.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows another problem above the button, and tries again with the same key", async () => {
    allowCreating();
    const requests = answer(() => problem(500, "internal-error"), created);
    await renderApp({ path });
    await fillIn();
    await save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side.");
    await save();
    await waitFor(() => {
      expect(window.location.pathname).toBe(`/facilities/${beachHouse.id}`);
    });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toEqual(requests[0]);
  });
});
