"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import type { ContactSort } from "@/lib/contacts/data";
import listStyles from "@/components/EventList/EventList.module.css";
import styles from "./contacts.module.css";

export function ContactDirectory({ sort, labels, cards, canCreate }: {
  sort: ContactSort;
  labels: Record<ContactSort, string>;
  cards: { name: string; card: ReactNode }[];
  canCreate: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const prefix = search.toLowerCase();
  const matches = cards.filter(({ name }) => name.toLowerCase().startsWith(prefix));

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.actions}>
          <label className={styles.actions}>
            Sort by
            <select value={sort} className={listStyles.filterSelect}
              onChange={(event) => router.replace(`/contacts?sort=${event.currentTarget.value}`, { scroll: false })}>
              {Object.entries(labels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <input
            type="search"
            aria-label="Search contacts"
            placeholder="Search"
            className={listStyles.filterSelect}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </div>
        {canCreate && <PixelButton href="/contacts/new">Create contact</PixelButton>}
      </div>
      {cards.length === 0 ? (
        <p>{canCreate ? "No contacts yet." : "No contact card is linked to your login."}</p>
      ) : matches.length === 0 ? (
        <p role="status">No matching contacts.</p>
      ) : (
        <div className={listStyles.scrollArea}>
          <ul className={listStyles.items}>{matches.map(({ card }) => card)}</ul>
        </div>
      )}
    </>
  );
}
