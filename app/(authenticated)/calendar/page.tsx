import { Calendar } from "@/components/Calendar/Calendar";
import { canEditEvents } from "@/lib/auth/roles";
import { requireHouseholdPageSession } from "../household-session";
import styles from "./page.module.css";

export default async function CalendarPage() {
  const session = await requireHouseholdPageSession();

  return (
    <main className={styles.page}>
      <section
        className={styles.panel}
        aria-label="Calendar"
      >
        <Calendar canEdit={canEditEvents(session.user.role)} />
      </section>
    </main>
  );
}
