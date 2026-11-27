import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, userRoles } from "@/db/schema";
import { AUTH_LIMITS, MS_PER_MINUTE } from "./constants";
import { clearSessionCookie, setSessionCookie } from "./cookies";
import { assertCurrentCredentials, type LoginCredentials } from "./credentials-lock";
import { UserNotFoundError } from "./errors";
import { getAuthSettings } from "./settings";
import { generateOpaqueToken, hashOpaqueToken } from "./tokens";
import type { UserRole } from "./roles";

type SessionDatabase = Pick<typeof db, "update">;

export type AuthenticatedSession = {
  id: number;
  user: {
    id: number;
    name: string;
    role: UserRole;
  };
  createdAt: Date;
  lastActiveAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
};

export async function createSession(
  userId: number,
  now = new Date(),
  expectedCredentials?: LoginCredentials,
): Promise<AuthenticatedSession> {
  const token = generateOpaqueToken();
  const tokenHash = hashOpaqueToken(token);
  const { idleSessionMinutes, absoluteSessionMinutes } = await getAuthSettings();
  const absoluteExpiresAt = new Date(
    now.getTime() + absoluteSessionMinutes * MS_PER_MINUTE,
  );
  const idleExpiresAt = getIdleExpiry(now, idleSessionMinutes, absoluteExpiresAt);

  const [user] = await db
    .select({ id: users.id, name: users.name, role: userRoles.name })
    .from(users)
    .innerJoin(userRoles, eq(users.roleId, userRoles.id))
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new UserNotFoundError(userId);
  }

  let cookieSet = false;
  let session: typeof sessions.$inferSelect;
  try {
    session = await db.transaction(async (tx) => {
      if (expectedCredentials) {
        await assertCurrentCredentials(tx, userId, expectedCredentials);
      }
      const [created] = await tx.insert(sessions).values({
        userId,
        tokenHash,
        lastActiveAt: now,
        idleExpiresAt,
        absoluteExpiresAt,
      }).returning();

      await setSessionCookie(token, absoluteExpiresAt);
      cookieSet = true;
      return created;
    });
  } catch (error) {
    if (cookieSet) await clearSessionCookie();
    throw error;
  }

  return {
    id: session.id,
    user,
    createdAt: session.createdAt,
    lastActiveAt: session.lastActiveAt,
    idleExpiresAt: session.idleExpiresAt,
    absoluteExpiresAt: session.absoluteExpiresAt,
  };
}

export async function findSessionByToken(
  token: string,
  now = new Date(),
): Promise<AuthenticatedSession | null> {
  const tokenHash = hashOpaqueToken(token);

  const [row] = await db
    .select({
      id: sessions.id,
      userId: sessions.userId,
      createdAt: sessions.createdAt,
      lastActiveAt: sessions.lastActiveAt,
      idleExpiresAt: sessions.idleExpiresAt,
      absoluteExpiresAt: sessions.absoluteExpiresAt,
      revokedAt: sessions.revokedAt,
      user: {
        id: users.id,
        name: users.name,
        role: userRoles.name,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .innerJoin(userRoles, eq(users.roleId, userRoles.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  if (!row) {
    return null;
  }

  const isRevoked = row.revokedAt !== null;
  const isIdleExpired = now >= row.idleExpiresAt;
  const isAbsoluteExpired = now >= row.absoluteExpiresAt;

  if (isRevoked) {
    return null;
  }

  if (isIdleExpired || isAbsoluteExpired) {
    await db.delete(sessions).where(eq(sessions.id, row.id));
    return null;
  }

  const { idleSessionMinutes } = await getAuthSettings();
  const storedIdleWindow = row.idleExpiresAt.getTime() - row.lastActiveAt.getTime();
  const activityInterval = Math.min(
    AUTH_LIMITS.activityWriteIntervalMs,
    idleSessionMinutes * MS_PER_MINUTE / 2,
    storedIdleWindow / 2,
  );
  const msSinceActive = now.getTime() - row.lastActiveAt.getTime();
  if (msSinceActive >= activityInterval) {
    const idleExpiresAt = getIdleExpiry(now, idleSessionMinutes, row.absoluteExpiresAt);

    await db
      .update(sessions)
      .set({ lastActiveAt: now, idleExpiresAt })
      .where(eq(sessions.id, row.id));

    return {
      id: row.id,
      user: row.user,
      createdAt: row.createdAt,
      lastActiveAt: now,
      idleExpiresAt,
      absoluteExpiresAt: row.absoluteExpiresAt,
    };
  }

  return {
    id: row.id,
    user: row.user,
    createdAt: row.createdAt,
    lastActiveAt: row.lastActiveAt,
    idleExpiresAt: row.idleExpiresAt,
    absoluteExpiresAt: row.absoluteExpiresAt,
  };
}

export async function refreshSession(
  sessionId: number,
  now = new Date(),
): Promise<void> {
  const [session] = await db
    .select({
      absoluteExpiresAt: sessions.absoluteExpiresAt,
      idleExpiresAt: sessions.idleExpiresAt,
      revokedAt: sessions.revokedAt,
    })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1);

  if (!session) {
    return;
  }

  if (
    session.revokedAt !== null ||
    now >= session.idleExpiresAt ||
    now >= session.absoluteExpiresAt
  ) {
    return;
  }

  const { idleSessionMinutes } = await getAuthSettings();
  const idleExpiresAt = getIdleExpiry(now, idleSessionMinutes, session.absoluteExpiresAt);

  await db
    .update(sessions)
    .set({ lastActiveAt: now, idleExpiresAt })
    .where(eq(sessions.id, sessionId));
}

function getIdleExpiry(now: Date, minutes: number, absoluteDeadline: Date): Date {
  return new Date(Math.min(now.getTime() + minutes * MS_PER_MINUTE, absoluteDeadline.getTime()));
}

export async function revokeSessionByToken(
  token: string,
  reason: string,
  now = new Date(),
): Promise<void> {
  const tokenHash = hashOpaqueToken(token);

  await db
    .update(sessions)
    .set({ revokedAt: now, revocationReason: reason })
    .where(eq(sessions.tokenHash, tokenHash));

  await clearSessionCookie();
}

export async function revokeAllUserSessions(
  userId: number,
  reason: string,
  now = new Date(),
  database: SessionDatabase = db,
): Promise<void> {
  await database
    .update(sessions)
    .set({ revokedAt: now, revocationReason: reason })
    .where(eq(sessions.userId, userId));
}
