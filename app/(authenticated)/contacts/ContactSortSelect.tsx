"use client";

import { useRouter } from "next/navigation";
import type { ContactSort } from "@/lib/contacts/data";
import listStyles from "@/components/EventList/EventList.module.css";
import styles from "./contacts.module.css";

export function ContactSortSelect({ sort, labels }: {
  sort: ContactSort;
  labels: Record<ContactSort, string>;
}) {
  const router = useRouter();
  return (
    <label className={styles.actions}>
      Sort by
      <select value={sort} className={listStyles.filterSelect}
        onChange={(event) => router.replace(`/contacts?sort=${event.currentTarget.value}`, { scroll: false })}>
        {Object.entries(labels).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
    </label>
  );
}
