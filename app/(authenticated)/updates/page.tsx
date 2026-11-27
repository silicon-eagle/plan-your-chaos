import { UpdateList } from "@/components/UpdateList/UpdateList";
import styles from "../events/page.module.css";
import { requireHouseholdPageSession } from "../household-session";

export default async function UpdatesPage() {
  await requireHouseholdPageSession();

  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-label="Updates">
        <UpdateList />
      </section>
    </main>
  );
}
