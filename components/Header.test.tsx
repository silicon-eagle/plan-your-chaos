import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { logoutAction } from "@/app/login/actions";
import { Header } from "./Header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/app/login/actions", () => ({
  logoutAction: vi.fn(),
}));

describe("Header", () => {
  it.each(["User", "Reader", "Admin"] as const)("links %s's visible name to their own account on desktop and mobile", (role) => {
    render(<Header activeUserName="Tim" role={role} />);
    const accountLinks = screen.getAllByRole("link", { name: "Tim" });
    expect(accountLinks).toHaveLength(2);
    for (const link of accountLinks) {
      expect(link).toHaveTextContent("Tim");
      expect(link).toHaveAttribute("href", "/user");
      expect(within(link).queryByRole("img")).not.toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(screen.queryByRole("link", { name: "Account" })).not.toBeInTheDocument();
  });

  it.each(["User", "Reader"] as const)("preserves household destinations for %s on desktop and in the mobile menu", (role) => {
    render(<Header activeUserName="Tim" role={role} />);
    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    const destinations = ["/", "/calendar", "/events", "/updates", "/contacts"];
    expect(within(navigation).getAllByRole("link").map((link) => link.getAttribute("href")))
      .toEqual(destinations);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));

    const mobileMenu = within(document.getElementById("mobile-navigation")!);
    expect(mobileMenu.getAllByRole("link").map((link) => link.getAttribute("href")))
      .toEqual(destinations);
  });

  it("gives Admin only administrative destinations and sign-out", () => {
    render(<Header activeUserName="Admin" role="Admin" />);
    const destinations = ["/users", "/settings"];
    const mainNavigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(mainNavigation).getAllByRole("link").map((link) => link.getAttribute("href")))
      .toEqual(destinations);
    expect(screen.getByRole("link", { name: "Plan Your Chaos" })).toHaveAttribute("href", "/users");
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const mobileMenu = within(document.getElementById("mobile-navigation")!);
    expect(mobileMenu.getAllByRole("link").map((link) => link.getAttribute("href")))
      .toEqual(destinations);
    expect(mobileMenu.getByRole("button", { name: "Logout" })).toBeInTheDocument();
  });

  it("renders the page links, logout button, and marks the current page", () => {
    render(
      <Header
        activeUserName="Adam"
        role="User"
      />,
    );

    expect(screen.getByRole("img", { name: "Plan Your Chaos" })).toHaveClass(
      "pixel-art",
    );
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "href",
      "/calendar",
    );
    expect(
      screen.getByRole("link", { name: "Events" }),
    ).toHaveAttribute("href", "/events");
    expect(
      screen.getByRole("link", { name: "Updates" }),
    ).toHaveAttribute("href", "/updates");
    expect(
      screen.getByRole("button", { name: "Logout" }),
    ).toBeInTheDocument();
  });

  it("does not render a user-switch link", () => {
    render(
      <Header
        activeUserName="Adam"
        role="User"
      />,
    );

    expect(
      screen.queryByRole("link", { name: /User:/ }),
    ).not.toBeInTheDocument();
  });

  it("opens and closes the mobile navigation", () => {
    render(
      <Header
        activeUserName="Adam"
        role="User"
      />,
    );

    const menuButton = screen.getByRole("button", {
      name: "Open navigation",
    });
    fireEvent.click(menuButton);

    expect(
      screen.getByRole("button", { name: "Close navigation" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getAllByRole("navigation", { name: "Main navigation" }),
    ).toHaveLength(2);
    const mobileNavigation = document.querySelector("#mobile-navigation")!;
    expect(within(mobileNavigation as HTMLElement).getByRole("link", {
      name: "Updates",
    })).toHaveAttribute("href", "/updates");

    fireEvent.keyDown(window, { key: "Escape" });

    expect(
      screen.getByRole("button", { name: "Open navigation" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("switches the default and hover sprites with the menu state", () => {
    render(
      <Header
        activeUserName="Adam"
        role="User"
      />,
    );

    const menuButton = screen.getByRole("button", {
      name: "Open navigation",
    });
    expect(
      Array.from(menuButton.querySelectorAll("img")).map((image) =>
        image.getAttribute("src"),
      ),
    ).toEqual([
      expect.stringContaining("/images/menu-closed.png"),
      expect.stringContaining("/images/menu-closed-hover.png"),
    ]);

    fireEvent.click(menuButton);

    expect(
      Array.from(
        screen
          .getByRole("button", { name: "Close navigation" })
          .querySelectorAll("img"),
      ).map((image) => image.getAttribute("src")),
    ).toEqual([
      expect.stringContaining("/images/menu-open.png"),
      expect.stringContaining("/images/menu-open-hover.png"),
    ]);
  });

  it("keeps the mobile logout form mounted while logout is dispatched", async () => {
    render(
      <Header
        activeUserName="Adam"
        role="User"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Open navigation" }),
    );

    const mobileNavigation = document.querySelector("#mobile-navigation");
    expect(mobileNavigation).not.toBeNull();

    fireEvent.click(
      within(mobileNavigation as HTMLElement).getByRole("button", {
        name: "Logout",
      }),
    );

    expect(document.querySelector("#mobile-navigation")).toBeInTheDocument();
    await waitFor(() => expect(logoutAction).toHaveBeenCalled());
  });
});
