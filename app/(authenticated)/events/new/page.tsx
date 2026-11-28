import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { EventForm } from "@/components/EventForm/EventForm";
import { db } from "@/db";
import { icons, users } from "@/db/schema";
import { formatDateKey, parseDateKey } from "@/lib/calendar/utils";
import { chooseRandomIcon } from "@/lib/events/icons";
import { getContactOptions } from "@/lib/events/attendance";
import { USER_ROLE_IDS } from "@/lib/auth/roles";
import { requireHouseholdPageSession } from "../../household-session";
import { createEvent } from "./actions";
import styles from "../events.module.css";

type NewEventPageProps = {
  searchParams: Promise<{ date?: string | string[] }>;
};

export default async function NewEventPage({
  searchParams,
}: NewEventPageProps) {
  const session = await requireHouseholdPageSession();
  if (session.user.role !== "User") redirect("/");

  const { date } = await searchParams;
  const requestedDate = typeof date === "string" ? parseDateKey(date) : null;
  const initialDate = formatDateKey(requestedDate ?? new Date());
  const [householdUsers, eventIcons, contacts] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        roleId: users.roleId,
      })
      .from(users)
      .where(eq(users.roleId, USER_ROLE_IDS.User))
      .orderBy(asc(users.name)),
    db
      .select({
        id: icons.id,
        name: icons.name,
        fileName: icons.fileName,
      })
      .from(icons)
      .orderBy(asc(icons.name)),
    getContactOptions(),
  ]);
  const defaultIcon = chooseRandomIcon(eventIcons);

  return (
    <main className={styles.page}>
      <section
        className={`pixel-border ${styles.panel}`}
        aria-labelledby="new-event-heading"
      >
        <h1 id="new-event-heading">Create Event</h1>
        <EventForm
          action={createEvent}
          initialDate={initialDate}
          users={householdUsers}
          contacts={contacts}
          activeUserId={session.user.id}
          icons={eventIcons}
          defaultIconId={defaultIcon.id}
        />
      </section>
    </main>
  );
}
