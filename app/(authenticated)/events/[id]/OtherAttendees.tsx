"use client";

import { useId, useState, type ReactNode } from "react";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import styles from "../events.module.css";

export function OtherAttendees({ children }: { children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();

  return (
    <div className={styles.otherAttendees}>
      <PixelButton
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? "Hide other attendees" : "Show other attendees"}
      </PixelButton>
      <div id={id} hidden={!expanded}>
        {children}
      </div>
    </div>
  );
}
