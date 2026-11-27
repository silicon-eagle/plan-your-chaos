import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  changeOwnPassword: vi.fn(),
  beginTotpChange: vi.fn(),
  completeTotpChange: vi.fn(),
  clearSessionCookie: vi.fn(),
  clearChallengeCookie: vi.fn(),
  qr: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/authorization", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth/account-credentials", () => ({
  changeOwnPassword: mocks.changeOwnPassword,
  beginTotpChange: mocks.beginTotpChange,
  completeTotpChange: mocks.completeTotpChange,
}));
vi.mock("@/lib/auth/cookies", () => ({
  clearSessionCookie: mocks.clearSessionCookie, clearChallengeCookie: mocks.clearChallengeCookie,
}));
vi.mock("qrcode", () => ({ default: { toDataURL: mocks.qr } }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { beginTotpChangeAction, changePasswordAction, completeTotpChangeAction } from "./credential-actions";

const session = { id: 8, user: { id: 3, name: "Reader", role: "Reader" } };
const current = { currentPassword: "old-password-long", currentCode: "123456" };

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue(session);
  mocks.redirect.mockImplementation(() => { throw new Error("REDIRECT"); });
});

describe("account credential actions", () => {
  it("does not allow a signed-out request to begin authenticator replacement", async () => {
    mocks.getSession.mockResolvedValue(null);
    await expect(beginTotpChangeAction({}, form(current))).rejects.toThrow("REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
    expect(mocks.beginTotpChange).not.toHaveBeenCalled();
    expect(mocks.qr).not.toHaveBeenCalled();
  });

  it("targets only the signed-in user and clears the cookies after a password change", async () => {
    mocks.changeOwnPassword.mockResolvedValue({ status: "changed" });
    const updated = { ...current, newPassword: "new-password-long", confirmation: "new-password-long" };
    await expect(changePasswordAction({}, form({ ...updated, userId: "99" }))).rejects.toThrow("REDIRECT");
    expect(mocks.changeOwnPassword).toHaveBeenCalledWith(session, updated);
    expect(mocks.clearSessionCookie).toHaveBeenCalledOnce();
    expect(mocks.clearChallengeCookie).toHaveBeenCalledOnce();
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });

  it("only sends setup data to the verified owner and leaves the session active", async () => {
    mocks.beginTotpChange.mockResolvedValue({ status: "pending", challengeId: "challenge", secret: "manual", uri: "uri" });
    mocks.qr.mockResolvedValue("data:image/png;base64,setup");
    await expect(beginTotpChangeAction({}, form(current))).resolves.toEqual({
      setup: { challengeId: "challenge", manualSecret: "manual", qrDataUrl: "data:image/png;base64,setup" },
    });
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });

  it("keeps the session active if the new authenticator code is invalid", async () => {
    mocks.completeTotpChange.mockResolvedValue({ status: "invalid", message: "Invalid code." });
    await expect(completeTotpChangeAction({}, form({ challengeId: "challenge", code: "123456" })))
      .resolves.toEqual({ error: "Invalid code." });
    expect(mocks.completeTotpChange).toHaveBeenCalledWith(session, "challenge", "123456");
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });

  it("redirects if the account session is revoked before verification", async () => {
    mocks.completeTotpChange.mockResolvedValue({ status: "session_expired", message: "Session expired." });
    await expect(completeTotpChangeAction({}, form({ challengeId: "challenge", code: "123456" })))
      .rejects.toThrow("REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });
});
