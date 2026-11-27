import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionToken: vi.fn(),
  findSessionByToken: vi.fn(),
  getAuthSettings: vi.fn(),
  updateAuthSettings: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/auth/cookies", () => ({ getSessionToken: mocks.getSessionToken }));
vi.mock("@/lib/auth/sessions", () => ({ findSessionByToken: mocks.findSessionByToken }));
vi.mock("@/lib/auth/settings", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/settings")>(),
  getAuthSettings: mocks.getAuthSettings,
  updateAuthSettings: mocks.updateAuthSettings,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

const settings = {
  idleSessionMinutes: 45,
  absoluteSessionMinutes: 480,
  challengeLifetimeMinutes: 5,
  lockoutMinutes: 10,
  maxFailedAttempts: 6,
};

function form() {
  const formData = new FormData();
  formData.set("idleSessionHours", "0.75");
  formData.set("absoluteSessionHours", "8");
  formData.set("challengeLifetimeMinutes", "5");
  formData.set("lockoutMinutes", "10");
  formData.set("maxFailedAttempts", "6");
  return formData;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSessionToken.mockResolvedValue("session-token");
  mocks.findSessionByToken.mockResolvedValue({ user: { id: 1, name: "Admin", role: "Admin" } });
  mocks.getAuthSettings.mockResolvedValue(settings);
});

describe("Settings", () => {
  it("renders current persisted values in a named native form", async () => {
    const { default: SettingsPage } = await import("./page");
    render(await SettingsPage());

    const formElement = screen.getByRole<HTMLFormElement>("form", { name: "Authentication settings" });
    expect(Object.fromEntries(new FormData(formElement))).toEqual({
      idleSessionHours: "0.75",
      absoluteSessionHours: "8",
      challengeLifetimeMinutes: "5",
      lockoutMinutes: "10",
      maxFailedAttempts: "6",
    });
    expect(screen.getByRole("spinbutton", { name: "Session idle timeout (hours)" })).toHaveValue(0.75);
    expect(screen.getByRole("spinbutton", { name: "Maximum session and cookie lifetime (hours)" })).toHaveValue(8);
    expect(screen.getByRole("button", { name: "Save settings" })).toBeInTheDocument();
  });

  it("does not read settings for a non-Admin page request", async () => {
    const { default: SettingsPage } = await import("./page");
    mocks.findSessionByToken.mockResolvedValue({ user: { id: 2, name: "User", role: "User" } });

    await expect(SettingsPage()).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/;"),
    });
    expect(mocks.getAuthSettings).not.toHaveBeenCalled();
  });

  it.each(["User", "Reader"])("does not parse or persist a direct write by a %s", async (role) => {
    const { saveSettingsAction } = await import("./actions");
    mocks.findSessionByToken.mockResolvedValue({ user: { id: 2, name: role, role } });
    const invalid = new FormData();

    await expect(saveSettingsAction({}, form())).rejects.toThrow("Forbidden");
    await expect(saveSettingsAction({}, invalid)).rejects.toThrow("Forbidden");
    expect(mocks.updateAuthSettings).not.toHaveBeenCalled();
  });

  it("returns the validation error without writing invalid Admin input", async () => {
    const { saveSettingsAction } = await import("./actions");
    const invalid = form();
    invalid.set("maxFailedAttempts", "0");

    await expect(saveSettingsAction({}, invalid)).resolves.toEqual({
      error: expect.stringMatching(/positive whole number/i),
    });
    expect(mocks.updateAuthSettings).not.toHaveBeenCalled();
  });

  it("persists validated changes and refreshes the Settings page", async () => {
    const { saveSettingsAction } = await import("./actions");

    await expect(saveSettingsAction({}, form())).resolves.toEqual({ message: "Settings saved." });
    expect(mocks.updateAuthSettings).toHaveBeenCalledWith(settings);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/settings");
  });

  it("preserves saved durations that do not divide evenly into decimal hours", async () => {
    const { default: SettingsPage } = await import("./page");
    const { saveSettingsAction } = await import("./actions");
    const existing = { ...settings, idleSessionMinutes: 1, absoluteSessionMinutes: 481 };
    mocks.getAuthSettings.mockResolvedValue(existing);
    render(await SettingsPage());

    const formElement = screen.getByRole<HTMLFormElement>("form", { name: "Authentication settings" });
    expect(formElement.checkValidity()).toBe(true);
    await expect(saveSettingsAction({}, new FormData(formElement))).resolves.toEqual({ message: "Settings saved." });
    expect(mocks.updateAuthSettings).toHaveBeenCalledWith(existing);
  });

  it("returns a generic UI error instead of exposing a storage failure", async () => {
    const { saveSettingsAction } = await import("./actions");
    mocks.updateAuthSettings.mockRejectedValue(new Error("storage details"));

    await expect(saveSettingsAction({}, form())).resolves.toEqual({ error: "Could not save settings. Try again." });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
