"use server";

import { redirect } from "next/navigation";
import { beginTotpChange, changeOwnPassword, completeTotpChange } from "@/lib/auth/account-credentials";
import { getSession } from "@/lib/auth/authorization";
import { clearChallengeCookie, clearSessionCookie } from "@/lib/auth/cookies";
import { createTotpQrDataUrl } from "@/lib/auth/totp-qr";

export type CredentialFormState = { error?: string };
export type TotpSetup = { challengeId: string; manualSecret: string; qrDataUrl: string };
type TotpFormState = CredentialFormState & { setup?: TotpSetup };

function readInput(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function readCurrentCredentials(form: FormData) {
  return {
    currentPassword: readInput(form, "currentPassword"),
    currentCode: readInput(form, "currentCode").trim(),
  };
}

async function signOutAfterChange(): Promise<never> {
  await clearSessionCookie();
  await clearChallengeCookie();
  redirect("/login");
}

async function requireAccountSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function changePasswordAction(
  _previous: CredentialFormState,
  form: FormData,
): Promise<CredentialFormState> {
  const session = await requireAccountSession();
  const result = await changeOwnPassword(session, {
    ...readCurrentCredentials(form),
    newPassword: readInput(form, "newPassword"),
    confirmation: readInput(form, "confirmation"),
  });
  if (result.status === "changed" || result.status === "session_expired") return signOutAfterChange();
  return { error: result.message };
}

export async function beginTotpChangeAction(
  _previous: TotpFormState,
  form: FormData,
): Promise<TotpFormState> {
  const session = await requireAccountSession();
  const result = await beginTotpChange(session, readCurrentCredentials(form));
  if (result.status === "session_expired") return signOutAfterChange();
  if (result.status !== "pending") return { error: result.message };
  return {
    setup: {
      challengeId: result.challengeId,
      manualSecret: result.secret,
      qrDataUrl: await createTotpQrDataUrl(result.uri),
    },
  };
}

export async function completeTotpChangeAction(
  _previous: CredentialFormState,
  form: FormData,
): Promise<CredentialFormState> {
  const session = await requireAccountSession();
  const result = await completeTotpChange(
    session,
    readInput(form, "challengeId"),
    readInput(form, "code").trim(),
  );
  if (result.status === "changed" || result.status === "session_expired") return signOutAfterChange();
  return { error: result.message };
}
