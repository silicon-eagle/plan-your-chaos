"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { PasswordField } from "@/app/login/PasswordField";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import { AUTH_LIMITS } from "@/lib/auth/constants";
import {
  beginTotpChangeAction,
  changePasswordAction,
  completeTotpChangeAction,
  type TotpSetup,
} from "./credential-actions";
import styles from "./SecurityForms.module.css";

function CodeField({ name, label }: { name: string; label: string }) {
  return (
    <label className={styles.codeField}>
      {label}
      <input
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`[0-9]{${AUTH_LIMITS.totpDigits}}`}
        maxLength={AUTH_LIMITS.totpDigits}
        required
      />
    </label>
  );
}

function CurrentCredentials({ passwordId }: { passwordId: string }) {
  return (
    <>
      <PasswordField id={passwordId} name="currentPassword" label="Current password" autoComplete="current-password" />
      <CodeField name="currentCode" label="Fresh code from your current authenticator" />
    </>
  );
}

function PasswordChangeForm() {
  const [state, action, pending] = useActionState(changePasswordAction, {});

  return (
    <form className={styles.form} action={action} aria-label="Change password">
      {state.error && <p role="alert">{state.error}</p>}
      <fieldset disabled={pending}>
        <CurrentCredentials passwordId="password-change-current" />
        <PasswordField id="password-change-new" name="newPassword" label="New password" autoComplete="new-password" />
        <PasswordField id="password-change-confirm" name="confirmation" label="Confirm new password" autoComplete="new-password" />
        <PixelButton type="submit">{pending ? "Changing password..." : "Change password"}</PixelButton>
      </fieldset>
    </form>
  );
}

function TotpConfirmationForm({ setup, startOver }: { setup: TotpSetup; startOver: () => void }) {
  const [state, action, pending] = useActionState(completeTotpChangeAction, {});

  return (
    <form className={styles.form} action={action} aria-label="Verify new authenticator">
      <p>Scan the QR code or enter the setup key in your new authenticator. Your old authenticator still works until you confirm the replacement.</p>
      <Image className={styles.qr} src={setup.qrDataUrl} alt="QR code for the new authenticator" width={200} height={200} unoptimized />
      <p>Manual setup key: <code className={styles.secret}>{setup.manualSecret}</code></p>
      {state.error && <p role="alert">{state.error}</p>}
      <fieldset disabled={pending}>
        <input type="hidden" name="challengeId" value={setup.challengeId} />
        <CodeField name="code" label="Code from your new authenticator" />
        <PixelButton type="submit">{pending ? "Verifying..." : "Verify and replace authenticator"}</PixelButton>
        <PixelButton type="button" onClick={startOver}>Start again</PixelButton>
      </fieldset>
    </form>
  );
}

function TotpChangeForm({ startOver }: { startOver: () => void }) {
  const [state, action, pending] = useActionState(beginTotpChangeAction, {});
  if (state.setup) return <TotpConfirmationForm setup={state.setup} startOver={startOver} />;

  return (
    <form className={styles.form} action={action} aria-label="Start authenticator replacement">
      {state.error && <p role="alert">{state.error}</p>}
      <fieldset disabled={pending}>
        <CurrentCredentials passwordId="totp-change-current" />
        <PixelButton type="submit">{pending ? "Verifying..." : "Set up new authenticator"}</PixelButton>
      </fieldset>
    </form>
  );
}

export function SecurityForms() {
  const [setupAttempt, setSetupAttempt] = useState(0);

  return (
    <>
      <p>Completing either change signs you out on all devices. Use a fresh authenticator code when signing back in.</p>
      <details className={styles.option}>
        <summary>Change password</summary>
        <PasswordChangeForm />
      </details>
      <details className={styles.option}>
        <summary>Replace authenticator (TOTP)</summary>
        <TotpChangeForm key={setupAttempt} startOver={() => setSetupAttempt((attempt) => attempt + 1)} />
      </details>
    </>
  );
}
