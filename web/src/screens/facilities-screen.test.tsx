import { expectAccessible, renderApp } from "@/test/render-app";
import { apiBaseUrl, calendar, lakeCabin, problem, server } from "@/test/server";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

const beachHouse = {
  ...lakeCabin,
  id: "0198c0de-0000-7000-8000-000000000009",
  name: "Beach House",
  capacity: 1,
  role: "administrator",
};

function answer(...facilities: object[]) {
  server.use(http.get(`${apiBaseUrl}/facilities`, () => HttpResponse.json(facilities)));
}

describe("FacilitiesScreen", () => {
  it("lists the facilities, and opens one", async () => {
    answer(lakeCabin, beachHouse);
    server.use(
      http.get(`${apiBaseUrl}/facilities/${beachHouse.id}/stays`, () =>
        HttpResponse.json({
          ...calendar(),
          facilityId: beachHouse.id,
          facilityName: beachHouse.name,
          capacity: beachHouse.capacity,
        }),
      ),
    );
    const { container } = await renderApp();

    const cabin = await screen.findByRole("link", { name: /Lake Cabin/ });
    expect(cabin).toHaveTextContent("Sleeps 12 people");
    expect(cabin).toHaveTextContent("You’re a member");
    const house = screen.getByRole("link", { name: /Beach House/ });
    expect(house).toHaveTextContent("Sleeps 1 person");
    expect(house).toHaveTextContent("You’re an administrator");
    expect(window.location.pathname).toBe("/facilities");
    expect(document.title).toBe("Your places – Facility Management");
    await expectAccessible(container);

    await userEvent.click(house);
    expect(
      await screen.findByRole("heading", { name: "Stays at Beach House" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Stays at Beach House – Facility Management");
    await userEvent.click(screen.getByRole("link", { name: "All your places" }));
    expect(await screen.findByRole("heading", { name: "Your places" })).toBeInTheDocument();
  });

  it("opens the only facility straight away", async () => {
    await renderApp();

    expect(await screen.findByRole("heading", { name: "Stays at Lake Cabin" })).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/facilities/${lakeCabin.id}`);
    expect(screen.queryByRole("link", { name: "All your places" })).not.toBeInTheDocument();
  });

  it("says so when there are none", async () => {
    answer();
    await renderApp();

    expect(await screen.findByText("You don’t have access to any places yet.")).toBeInTheDocument();
  });

  it("shows a problem", async () => {
    server.use(http.get(`${apiBaseUrl}/facilities`, () => problem(500, "internal-error")));
    await renderApp();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong on our side.");
  });
});
