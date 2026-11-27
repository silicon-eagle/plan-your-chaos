"use client";

import { useState } from "react";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import styles from "./login.module.css";

type Props = {
  id?: string;
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
};

export function PasswordField({ label, name, id = name, autoComplete }: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.passwordControl}>
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${styles.input} ${styles.passwordInput}`}
        />
        <PixelButton
          type="button"
          className={styles.passwordVisibilityButton}
          aria-controls={id}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? "Hide" : "Show"}
        </PixelButton>
      </div>
    </div>
  );
}
