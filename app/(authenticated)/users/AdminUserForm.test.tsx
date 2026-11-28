import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ManagedUser } from "@/lib/auth/admin-service";

const mocks = vi.hoisted(() => ({
  manageUserAction: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("./actions", () => ({ manageUserAction: mocks.manageUserAction }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));

import { AdminUserForm } from "./AdminUserForm";

const users: ManagedUser[] = [
  { id: 1, name: "Admin", role: "Admin", hasPassword: true, mustSetPassword: false, hasTotp: true, readerAllIcons: true, readerIconIds: [] },
  { id: 2, name: "Tim", role: "User", hasPassword: false, mustSetPassword: false, hasTotp: false, readerAllIcons: true, readerIconIds: [] },
  { id: 3, name: "Visitor", role: "Reader", hasPassword: true, mustSetPassword: true, hasTotp: false, readerAllIcons: false, readerIconIds: [4] },
];
const icons = [
  { id: 4, name: "Music", fileName: "music" },
  { id: 7, name: "Christmas", fileName: "christmas" },
];

beforeEach(() => {
  vi.resetAllMocks();
});

describe("admin account management", () => {
  it("creates a Reader for this contact with a separate sign-in name", () => {
    render(<AdminUserForm contactId={8} currentUserId={1} />);
    const create = screen.getByRole("form", { name: "Create account" });
    expect(within(create).getByRole("textbox", { name: "Sign-in name" })).toHaveValue("");
    expect(within(create).queryByRole("combobox")).not.toBeInTheDocument();
    expect(new FormData(create as HTMLFormElement).get("contactId")).toBe("8");
    expect(new FormData(create as HTMLFormElement).get("operation")).toBe("create-reader");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("shows setup status and management controls only for the selected user", () => {
    const { container } = render(<AdminUserForm user={users[1]} currentUserId={1} />);
    expect(screen.getByText("No password issued")).toBeInTheDocument();
    expect(screen.getByText("Authenticator not enrolled")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Create account" })).not.toBeInTheDocument();
    expect(screen.queryByText("Visitor")).not.toBeInTheDocument();
    for (const form of container.querySelectorAll("form")) {
      expect(new FormData(form).get("userId")).toBe("2");
    }
  });

  it("never offers Admin rename, demotion, or deletion controls", () => {
    render(<AdminUserForm user={users[0]} currentUserId={1} />);
    const admin = screen.getByRole("article", { name: "Admin" });
    expect(within(admin).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(admin).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(admin).queryByText("Delete account")).not.toBeInTheDocument();
    expect(within(admin).getByText(/signs you out/)).toBeInTheDocument();
  });

  it("requires named confirmation and warns about cascading event deletion", () => {
    render(<AdminUserForm user={users[1]} currentUserId={1} />);
    const account = screen.getByRole("article", { name: "Tim" });
    const summary = within(account).getByText("Delete account");
    fireEvent.click(summary);
    expect(within(account).getByText(/all events organised by Tim/)).toBeInTheDocument();
    expect(within(account).getByLabelText('Type "Tim" to confirm')).toBeRequired();
  });

  it("keeps the generated password visible without offering another login for the same contact", async () => {
    mocks.manageUserAction
      .mockResolvedValueOnce({ message: "Created.", temporaryPassword: "one-time-secret", createdUserId: 2 });
    const { rerender } = render(<AdminUserForm contactId={8} currentUserId={1} />);
    const form = screen.getByRole("form", { name: "Create account" });
    fireEvent.submit(form);
    expect(await screen.findByText("one-time-secret")).toBeInTheDocument();
    rerender(<AdminUserForm contactId={8} contactLinked currentUserId={1} />);
    expect(screen.getByText("one-time-secret")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Manage account" })).not.toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("keeps a self-reset password visible while disabling further management", async () => {
    mocks.manageUserAction.mockResolvedValue({
      message: "Password issued.", temporaryPassword: "admin-secret", signedOut: true,
    });
    render(<AdminUserForm user={users[0]} currentUserId={1} />);
    fireEvent.submit(screen.getByRole("form", { name: "Reset authentication for Admin" }));
    expect(await screen.findByText("admin-secret")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("shows actual icon images and selected grants for an existing Reader", () => {
    render(
      <AdminUserForm
        user={users[2]}
        currentUserId={1}
        icons={icons}
      />,
    );

    expect(screen.getByRole("group", { name: "Reader event visibility" }))
      .toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Music icon" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Christmas icon" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Music icon permission" }))
      .toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Christmas icon permission" }))
      .not.toBeChecked();
  });

  it("disables individual icon choices when All icons is selected", () => {
    render(
      <AdminUserForm
        user={{ ...users[2], readerAllIcons: true, readerIconIds: [] }}
        currentUserId={1}
        icons={icons}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "All icons" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Music icon permission" }))
      .toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Christmas icon permission" }))
      .toBeDisabled();
  });

  it("keeps a household account editable without offering conversion to a guest", () => {
    render(
      <AdminUserForm user={users[1]} currentUserId={1} icons={icons} />,
    );

    const form = screen.getByRole("form", { name: "Edit Tim" }) as HTMLFormElement;
    expect(within(form).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(form).getByLabelText("Name")).toHaveValue("Tim");
    expect(new FormData(form).get("readerAllIcons")).toBe("true");
  });

  it("offers promotion of a Reader to household User without retaining icon restrictions", () => {
    render(<AdminUserForm user={users[2]} currentUserId={1} icons={icons} />);
    const form = screen.getByRole("form", { name: "Edit Visitor" }) as HTMLFormElement;
    fireEvent.change(within(form).getByRole("combobox", { name: "Role" }), { target: { value: "User" } });
    const data = new FormData(form);
    expect(data.get("role")).toBe("User");
    expect(data.get("readerAllIcons")).toBe("true");
    expect(data.getAll("readerIconIds")).toEqual([]);
    expect(within(form).getByText(/guest attendance/i)).toBeVisible();
  });

  it("submits selected icon ids from the image grid", () => {
    render(
      <AdminUserForm
        user={users[2]}
        currentUserId={1}
        icons={icons}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", {
      name: "Christmas icon permission",
    }));

    const form = screen.getByRole("form", { name: "Edit Visitor" });
    expect(form).toBeInstanceOf(HTMLFormElement);
    if (!(form instanceof HTMLFormElement)) {
      throw new Error("Missing edit form");
    }
    expect(new FormData(form).getAll("readerIconIds")).toEqual(["4", "7"]);
  });

  it("refreshes the current account page after a successful update", async () => {
    mocks.manageUserAction.mockResolvedValue({
      message: "Account updated.",
      updatedUserId: 3,
    });
    render(
      <AdminUserForm
        user={users[2]}
        currentUserId={1}
        icons={icons}
      />,
    );

    fireEvent.submit(screen.getByRole("form", { name: "Edit Visitor" }));

    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  });
});
