import "server-only";

import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { accountTotpChanges, sessions, users } from "@/db/schema";
import { invalidateUserChallenges } from "./challenges";
import { AUTH_LIMITS, MS_PER_MINUTE } from "./constants";
import { recordFailedAttempt } from "./failures";
import { hashPassword, validateNewPassword, verifyPassword } from "./passwords";
import { type AuthenticatedSession, revokeAllUserSessions } from "./sessions";
import { type AuthSettings, getAuthSettings } from "./settings";
import { createTotpEnrollment, verifyTotpCode } from "./totp";
import { decryptTotpSecret, encryptTotpSecret } from "./totp-encryption";

type AccountSession = Pick<AuthenticatedSession, "id"> & { user: Pick<AuthenticatedSession["user"], "id"> };
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type CurrentCredentials = { currentPassword: string; currentCode: string };
type PasswordChange = CurrentCredentials & { newPassword: string; confirmation: string };
type ErrorResult = { status: "expired" | "invalid" | "session_expired"; message: string };
type ChangeResult = ErrorResult | { status: "changed" };
type SetupResult = ErrorResult | { status: "pending"; challengeId: string; secret: string; uri: string };

const SESSION_EXPIRED = { status: "session_expired", message: "Your session expired. Sign in again." } as const;
const SETUP_EXPIRED = { status: "expired", message: "This setup expired. Start again." } as const;
const INVALID_CREDENTIALS = {
  status: "invalid",
  message: "Could not verify your credentials. Use your current password and a fresh authenticator code.",
} as const;
const RESET_LOGIN_FAILURES = { failedLoginCount: 0, lockedUntil: null } as const;

async function lockAccount(tx: Transaction, session: AccountSession, at?: Date) {
  const [user] = await tx.select({
    id: users.id,
    name: users.name,
    passwordHash: users.passwordHash,
    totpSecretEncrypted: users.totpSecretEncrypted,
    totpEnabledAt: users.totpEnabledAt,
    lastTotpCounter: users.lastTotpCounter,
    lockedUntil: users.lockedUntil,
  }).from(users).where(eq(users.id, session.user.id)).for("update").limit(1);
  if (!user) return null;

  const [active] = await tx.select({
    idleExpiresAt: sessions.idleExpiresAt,
    absoluteExpiresAt: sessions.absoluteExpiresAt,
  }).from(sessions).where(and(
    eq(sessions.id, session.id),
    eq(sessions.userId, user.id),
    isNull(sessions.revokedAt),
  )).for("update").limit(1);
  const now = at ?? new Date();
  if (!active || now >= active.idleExpiresAt || now >= active.absoluteExpiresAt) return null;
  return { user, now };
}

function isTotpCode(code: string): boolean {
  return code.length === AUTH_LIMITS.totpDigits && /^\d+$/.test(code);
}

async function verifyCurrentCredentials(
  tx: Transaction,
  user: NonNullable<Awaited<ReturnType<typeof lockAccount>>>["user"],
  credentials: CurrentCredentials,
  settings: AuthSettings,
  now: Date,
): Promise<number | null> {
  if (!user.passwordHash || !user.totpSecretEncrypted || !user.totpEnabledAt) return null;
  if (user.lockedUntil && now < user.lockedUntil) return null;
  if (user.lockedUntil) {
    await tx.update(users).set(RESET_LOGIN_FAILURES).where(eq(users.id, user.id));
  }

  if (
    credentials.currentPassword.length <= AUTH_LIMITS.passwordMaxLength &&
    isTotpCode(credentials.currentCode) &&
    await verifyPassword(user.passwordHash, credentials.currentPassword)
  ) {
    const result = verifyTotpCode(decryptTotpSecret(user.totpSecretEncrypted), credentials.currentCode, now);
    if (result.valid && result.counter !== null &&
      (user.lastTotpCounter === null || result.counter > user.lastTotpCounter)) {
      return result.counter;
    }
  }

  await recordFailedAttempt(tx, user.id, now, settings);
  return null;
}

async function invalidateAccountAuthentication(
  tx: Transaction,
  userId: number,
  reason: "user:change-password" | "user:change-totp",
  now: Date,
) {
  await invalidateUserChallenges(userId, now, tx);
  await revokeAllUserSessions(userId, reason, now, tx);
  await tx.delete(accountTotpChanges).where(inArray(
    accountTotpChanges.sessionId,
    tx.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId)),
  ));
}

export async function changeOwnPassword(
  session: AccountSession,
  input: PasswordChange,
  at?: Date,
): Promise<ChangeResult> {
  const error = validateNewPassword(input.newPassword, input.confirmation);
  if (error) return { status: "invalid", message: error };
  if (input.newPassword === input.currentPassword) {
    return { status: "invalid", message: "Choose a password different from your current one." };
  }

  const settings = await getAuthSettings();
  return db.transaction(async (tx) => {
    const locked = await lockAccount(tx, session, at);
    if (!locked) return SESSION_EXPIRED;
    const { user, now } = locked;
    const counter = await verifyCurrentCredentials(tx, user, input, settings, now);
    if (counter === null) return INVALID_CREDENTIALS;

    await tx.update(users).set({
      ...RESET_LOGIN_FAILURES,
      passwordHash: await hashPassword(input.newPassword),
      lastTotpCounter: counter,
      mustSetPassword: false,
    }).where(eq(users.id, user.id));
    await invalidateAccountAuthentication(tx, user.id, "user:change-password", now);
    return { status: "changed" };
  });
}

export async function beginTotpChange(
  session: AccountSession,
  input: CurrentCredentials,
  at?: Date,
): Promise<SetupResult> {
  const settings = await getAuthSettings();
  return db.transaction(async (tx) => {
    const locked = await lockAccount(tx, session, at);
    if (!locked) return SESSION_EXPIRED;
    const { user, now } = locked;
    const counter = await verifyCurrentCredentials(tx, user, input, settings, now);
    if (counter === null) return INVALID_CREDENTIALS;

    const { secret, uri } = createTotpEnrollment(user.name);
    const challenge = {
      challengeId: randomUUID(),
      secretEncrypted: encryptTotpSecret(secret),
      expiresAt: new Date(now.getTime() + settings.challengeLifetimeMinutes * MS_PER_MINUTE),
    };
    await tx.insert(accountTotpChanges).values({ ...challenge, sessionId: session.id })
      .onConflictDoUpdate({ target: accountTotpChanges.sessionId, set: challenge });
    await tx.update(users).set({ ...RESET_LOGIN_FAILURES, lastTotpCounter: counter })
      .where(eq(users.id, user.id));

    return { status: "pending", challengeId: challenge.challengeId, secret, uri };
  });
}

export async function completeTotpChange(
  session: AccountSession,
  challengeId: string,
  code: string,
  at?: Date,
): Promise<ChangeResult> {
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(challengeId)) {
    return SETUP_EXPIRED;
  }
  return db.transaction(async (tx) => {
    const locked = await lockAccount(tx, session, at);
    if (!locked) return SESSION_EXPIRED;
    const { user, now } = locked;
    if (user.lockedUntil && now < user.lockedUntil) return INVALID_CREDENTIALS;

    const [pending] = await tx.select({ secretEncrypted: accountTotpChanges.secretEncrypted })
      .from(accountTotpChanges).where(and(
        eq(accountTotpChanges.sessionId, session.id),
        eq(accountTotpChanges.challengeId, challengeId),
        gt(accountTotpChanges.expiresAt, now),
      )).for("update").limit(1);
    if (!pending) return SETUP_EXPIRED;
    const checked = isTotpCode(code) ? verifyTotpCode(decryptTotpSecret(pending.secretEncrypted), code, now) : null;
    if (!checked?.valid || checked.counter === null) {
      return { status: "invalid", message: "Enter a valid code from your new authenticator." };
    }

    await tx.update(users).set({
      ...RESET_LOGIN_FAILURES,
      totpSecretEncrypted: pending.secretEncrypted,
      totpEnabledAt: now,
      lastTotpCounter: checked.counter,
    }).where(eq(users.id, user.id));
    await invalidateAccountAuthentication(tx, user.id, "user:change-totp", now);
    return { status: "changed" };
  });
}
