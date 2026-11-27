"use client";

import { useActionState, useState } from "react";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import { MINUTES_PER_HOUR } from "@/lib/auth/constants";
import type { AuthSettings } from "@/lib/auth/settings";
import styles from "../users/admin.module.css";
import { saveSettingsAction } from "./actions";

const fields = [
  { name: "idleSessionHours", label: "Session idle timeout (hours)", minutes: "idleSessionMinutes" },
  { name: "absoluteSessionHours", label: "Maximum session and cookie lifetime (hours)", minutes: "absoluteSessionMinutes" },
  { name: "challengeLifetimeMinutes", label: "Sign-in challenge lifetime (minutes)" },
  { name: "lockoutMinutes", label: "Lockout (minutes)" },
  { name: "maxFailedAttempts", label: "Maximum failed sign-in attempts" },
] as const satisfies readonly (
  | { name: string; label: string; minutes: keyof AuthSettings }
  | { name: keyof AuthSettings; label: string }
)[];

export function SettingsForm({ settings }: { settings: AuthSettings }) {
  const [state, action, pending] = useActionState(saveSettingsAction, {});
  const [values, setValues] = useState<Partial<Record<(typeof fields)[number]["name"], string>>>({});

  return (
    <form action={action} aria-label="Authentication settings">
      <div aria-live="polite" aria-atomic="true">
        {state.error && <p className={styles.feedback} role="alert">{state.error}</p>}
        {state.message && <p className={styles.feedback}>{state.message}</p>}
      </div>
      <fieldset className={styles.fields} disabled={pending}>
        {fields.map((field) => {
          const { name, label } = field;
          const inHours = "minutes" in field;
          const savedValue = inHours
            ? Number((settings[field.minutes] / MINUTES_PER_HOUR).toFixed(6))
            : settings[field.name];

          return (
            <label className={styles.field} key={name}>
              {label}
              <input
                className={styles.input}
                name={name}
                type="number"
                min={inHours ? 1 / MINUTES_PER_HOUR : 1}
                step={inHours ? "any" : 1}
                required
                value={values[name] ?? savedValue}
                onChange={(event) => {
                  const { value } = event.currentTarget;
                  setValues((current) => ({ ...current, [name]: value }));
                }}
              />
            </label>
          );
        })}
        <p>Session durations are saved to the nearest minute.</p>
        <PixelButton type="submit">Save settings</PixelButton>
      </fieldset>
    </form>
  );
}
