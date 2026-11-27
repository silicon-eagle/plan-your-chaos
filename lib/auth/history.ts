import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { sessionHistory } from "@/db/schema";

const PAGE_SIZE = 25;

type AccountHistoryRow = {
  sessionId: number;
  startedAtMs: number | null;
  idleExpiresAtMs: number | null;
  absoluteExpiresAtMs: number | null;
  expiresAtMs: number;
  revokedAtMs: number | null;
  signedOut: boolean;
};

export type AccountHistorySession = {
  sessionId: number;
  signedInAt: Date | null;
  idleExpiresAt: Date | null;
  absoluteExpiresAt: Date | null;
  expiresAt: Date;
  endedAt: Date | null;
  status: "active" | "expired" | "revoked" | "signed_out";
};

export type AccountHistoryPage = { sessions: AccountHistorySession[]; hasNextPage: boolean };

function nullableDate(milliseconds: number | null): Date | null {
  return milliseconds === null ? null : new Date(milliseconds);
}

export async function getAccountHistory(
  userId: number,
  page: number,
  now = new Date(),
): Promise<AccountHistoryPage> {
  const startedAt = sql`COALESCE(${sessionHistory.startedAt}, ${sessionHistory.signedInAt})`;
  const { rows } = await db.execute<AccountHistoryRow>(sql`
    SELECT ${sessionHistory.sessionId} AS "sessionId",
      (EXTRACT(EPOCH FROM ${startedAt}) * 1000)::double precision AS "startedAtMs",
      (EXTRACT(EPOCH FROM ${sessionHistory.idleExpiresAt}) * 1000)::double precision AS "idleExpiresAtMs",
      (EXTRACT(EPOCH FROM ${sessionHistory.absoluteExpiresAt}) * 1000)::double precision AS "absoluteExpiresAtMs",
      (EXTRACT(EPOCH FROM ${sessionHistory.expiresAt}) * 1000)::double precision AS "expiresAtMs",
      (EXTRACT(EPOCH FROM ${sessionHistory.revokedAt}) * 1000)::double precision AS "revokedAtMs",
      ${sessionHistory.signedOut} AS "signedOut"
    FROM ${sessionHistory}
    WHERE ${sessionHistory.userId} = ${userId}
    ORDER BY ${startedAt} DESC NULLS LAST, ${sessionHistory.sessionId} DESC
    LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}
  `);

  return {
    sessions: rows.slice(0, PAGE_SIZE).map((row): AccountHistorySession => {
      const expired = row.expiresAtMs <= now.getTime();
      const expiresAt = new Date(row.expiresAtMs);
      const revokedAt = nullableDate(row.revokedAtMs);
      return {
        sessionId: row.sessionId,
        signedInAt: nullableDate(row.startedAtMs),
        idleExpiresAt: nullableDate(row.idleExpiresAtMs),
        absoluteExpiresAt: nullableDate(row.absoluteExpiresAtMs),
        expiresAt,
        endedAt: revokedAt ?? (expired ? expiresAt : null),
        status: revokedAt ? (row.signedOut ? "signed_out" : "revoked")
          : expired ? "expired" : "active",
      };
    }),
    hasNextPage: rows.length > PAGE_SIZE,
  };
}
