import { getTableName } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  verifyPassword: vi.fn(),
  hashPassword: vi.fn(),
  verifyTotpCode: vi.fn(),
  revokeAllUserSessions: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: { transaction: mocks.transaction } }));
vi.mock("./settings", () => ({
  getAuthSettings: vi.fn(async () => ({
    maxFailedAttempts: 5, lockoutMinutes: 15, challengeLifetimeMinutes: 10,
  })),
}));
vi.mock("./passwords", async (original) => ({
  ...await original<typeof import("./passwords")>(),
  verifyPassword: mocks.verifyPassword,
  hashPassword: mocks.hashPassword,
}));
vi.mock("./totp", () => ({
  createTotpEnrollment: () => ({ secret: "pending-secret", uri: "pending-uri" }),
  verifyTotpCode: mocks.verifyTotpCode,
}));
vi.mock("./totp-encryption", () => ({
  encryptTotpSecret: (secret: string) => `encrypted:${secret}`,
  decryptTotpSecret: (secret: string) => secret.replace("encrypted:", ""),
}));
vi.mock("./sessions", () => ({ revokeAllUserSessions: mocks.revokeAllUserSessions }));

import { beginTotpChange, changeOwnPassword, completeTotpChange } from "./account-credentials";

const now = new Date("2026-02-01T10:00:00Z");
const account = { id: 8, user: { id: 3 } };
const reauthentication = { currentPassword: "old-password-long", currentCode: "123456" };
const newPassword = {
  ...reauthentication, newPassword: "new-password-long", confirmation: "new-password-long",
};
const challengeId = "8d352aa1-1f30-4d8e-81cc-7e7d737139e8";
const selectRows: Record<string, unknown[]> = {};
const updates = vi.fn();
const enrollmentValues = vi.fn();
const tx = {
  select: vi.fn(() => ({
    from: (table: Parameters<typeof getTableName>[0]) => ({
      where: () => ({
        for: () => ({ limit: () => Promise.resolve(selectRows[getTableName(table)] ?? []) }),
      }),
    }),
  })),
  update: vi.fn((table: Parameters<typeof getTableName>[0]) => ({
    set: (values: unknown) => ({ where: async () => { updates(getTableName(table), values); } }),
  })),
  insert: vi.fn(() => ({
    values: (values: unknown) => ({
      onConflictDoUpdate: async () => { enrollmentValues(values); },
    }),
  })),
  delete: vi.fn(() => ({ where: vi.fn() })),
};

beforeEach(() => {
  vi.clearAllMocks();
  selectRows.users = [{
    id: 3, name: "Alice", passwordHash: "old-hash", totpSecretEncrypted: "encrypted:old-secret",
    totpEnabledAt: now, lastTotpCounter: 10, lockedUntil: null,
  }];
  selectRows.sessions = [{
    idleExpiresAt: new Date("2026-02-01T11:00:00Z"),
    absoluteExpiresAt: new Date("2026-02-01T12:00:00Z"),
  }];
  selectRows.account_totp_changes = [];
  mocks.transaction.mockImplementation((fn: (value: typeof tx) => unknown) => fn(tx));
  mocks.verifyPassword.mockResolvedValue(true);
  mocks.verifyTotpCode.mockReturnValue({ valid: true, counter: 11 });
  mocks.hashPassword.mockResolvedValue("new-hash");
});

describe("self-service credentials", () => {
  it("does not change credentials when the locked session is already past its deadline", async () => {
    selectRows.sessions = [{ idleExpiresAt: now, absoluteExpiresAt: new Date("2026-02-01T12:00:00Z") }];

    expect(await changeOwnPassword(account, newPassword, now)).toMatchObject({ status: "session_expired" });
    expect(mocks.verifyPassword).not.toHaveBeenCalled();
  });

  it("does not change credentials when the current authenticator code was already used", async () => {
    mocks.verifyTotpCode.mockReturnValue({ valid: true, counter: 10 });

    expect(await changeOwnPassword(account, newPassword, now)).toMatchObject({ status: "invalid" });
    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();
  });

  it("updates the password and revokes sessions in the same transaction", async () => {
    expect(await changeOwnPassword(account, newPassword, now)).toEqual({ status: "changed" });
    expect(updates).toHaveBeenCalledWith("users", expect.objectContaining({ passwordHash: "new-hash" }));
    expect(mocks.revokeAllUserSessions).toHaveBeenCalledWith(3, "user:change-password", now, tx);
  });

  it("stores an encrypted replacement without replacing the existing authenticator yet", async () => {
    expect(await beginTotpChange(account, reauthentication, now)).toMatchObject({
      status: "pending", secret: "pending-secret", uri: "pending-uri",
    });
    expect(enrollmentValues).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 8,
      secretEncrypted: "encrypted:pending-secret",
      expiresAt: new Date("2026-02-01T10:10:00Z"),
    }));
    expect(updates).not.toHaveBeenCalledWith("users", expect.objectContaining({
      totpSecretEncrypted: expect.anything(),
    }));
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();
  });

  it("activates only a verified replacement for the active session, then revokes all sessions", async () => {
    expect(await completeTotpChange(account, challengeId, "123456", now)).toMatchObject({ status: "expired" });
    expect(mocks.verifyTotpCode).not.toHaveBeenCalled();
    selectRows.account_totp_changes = [{ secretEncrypted: "encrypted:pending-secret" }];
    mocks.verifyTotpCode.mockReturnValueOnce({ valid: false, counter: null });
    expect(await completeTotpChange(account, challengeId, "123456", now)).toMatchObject({ status: "invalid" });
    expect(mocks.revokeAllUserSessions).not.toHaveBeenCalled();

    expect(await completeTotpChange(account, challengeId, "123456", now)).toEqual({ status: "changed" });
    expect(updates).toHaveBeenCalledWith("users", expect.objectContaining({ totpSecretEncrypted: "encrypted:pending-secret" }));
    expect(mocks.revokeAllUserSessions).toHaveBeenCalledWith(3, "user:change-totp", now, tx);
  });
});
