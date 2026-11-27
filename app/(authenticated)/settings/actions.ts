"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/authorization";
import { parseAuthSettings, updateAuthSettings } from "@/lib/auth/settings";
import { logger } from "@/lib/logging/logger";

type SettingsActionState = { error?: string; message?: string };

export async function saveSettingsAction(
  _previous: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const session = await requireRole(["Admin"]);
  const parsed = parseAuthSettings(formData);
  if (!parsed.ok) return { error: parsed.message };

  try {
    await updateAuthSettings(parsed.settings);
  } catch (error) {
    logger.error("auth.settings.update.failed", { userId: session.user.id, error });
    return { error: "Could not save settings. Try again." };
  }

  revalidatePath("/settings");
  return { message: "Settings saved." };
}
