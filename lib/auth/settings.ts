import "server-only";

import { eq, getTableColumns } from "drizzle-orm";
import { db } from "@/db";
import { applicationSettings } from "@/db/schema";
import { MINUTES_PER_HOUR } from "./constants";

const { id, ...authSettingColumns } = getTableColumns(applicationSettings);

export type AuthSettings = Omit<typeof applicationSettings.$inferSelect, "id">;

const fields: Record<keyof AuthSettings, { label: string; hoursField?: string }> = {
  idleSessionMinutes: { label: "Session idle timeout", hoursField: "idleSessionHours" },
  absoluteSessionMinutes: { label: "Maximum session and cookie lifetime", hoursField: "absoluteSessionHours" },
  challengeLifetimeMinutes: { label: "Login challenge lifetime" },
  lockoutMinutes: { label: "Lockout duration" },
  maxFailedAttempts: { label: "Failed-attempt limit" },
};

const settingsRow = eq(id, 1);

export async function getAuthSettings(): Promise<AuthSettings> {
  const [settings] = await db.select(authSettingColumns)
    .from(applicationSettings).where(settingsRow).limit(1);
  if (!settings) throw new Error("Missing application settings row");
  return settings;
}

export async function updateAuthSettings(settings: AuthSettings): Promise<void> {
  const [saved] = await db.update(applicationSettings).set(settings)
    .where(settingsRow).returning({ id });
  if (!saved) throw new Error("Missing application settings row");
}

export function parseAuthSettings(form: FormData):
  | { ok: true; settings: AuthSettings }
  | { ok: false; message: string } {
  const settings: AuthSettings = {
    idleSessionMinutes: 0,
    absoluteSessionMinutes: 0,
    challengeLifetimeMinutes: 0,
    lockoutMinutes: 0,
    maxFailedAttempts: 0,
  };
  for (const key of Object.keys(settings) as (keyof AuthSettings)[]) {
    const { label, hoursField } = fields[key];
    const raw = form.get(hoursField ?? key);
    if (hoursField) {
      const hours = typeof raw === "string" && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)
        ? Number(raw)
        : 0;
      const minutes = Math.round(hours * MINUTES_PER_HOUR);
      if (hours < 1 / MINUTES_PER_HOUR || minutes > 2_147_483_647) {
        return { ok: false, message: `${label} must be a valid duration in hours (at least one minute).` };
      }
      settings[key] = minutes;
      continue;
    }

    const value = typeof raw === "string" && /^\d+$/.test(raw)
      ? Number(raw)
      : 0;
    if (!Number.isInteger(value) || value < 1 || value > 2_147_483_647) {
      return { ok: false, message: `${label} must be a positive whole number.` };
    }
    settings[key] = value;
  }
  return { ok: true, settings };
}
