"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { eventAttendants, eventContacts, events } from "@/db/schema";
import { requireRole } from "@/lib/auth/authorization";
import { insertAttendance, validAttendance } from "@/lib/events/attendance";
import { revalidateEvent } from "@/lib/events/revalidate";
import { parseEventFormData } from "@/lib/events/form-data";
import { resolveEventIconId } from "@/lib/events/icons";
import { isEventOwner } from "@/lib/events/owners";
import {
  logger,
  withDatabaseLogging,
} from "@/lib/logging/logger";
import type { EventFormState } from "../../form-state";

export async function updateEvent(
  eventId: number,
  _state: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  await requireRole(["User"]);
  const parsed = parseEventFormData(formData);

  if ("error" in parsed) {
    logger.warn("event.update.rejected", {
      eventId,
      reason: "invalid_form",
    });
    return { error: parsed.error };
  }

  const {
    title,
    startsAt,
    endsAt,
    allDay,
    hidden,
    userId,
    notes,
    attendantIds,
    contactIds,
    iconId: submittedIconId,
  } = parsed.data;

  if (!(await isEventOwner(userId))) {
    logger.warn("event.update.rejected", { eventId, reason: "invalid_owner" });
    return { error: "Select an organiser with the User role." };
  }

  if (!(await validAttendance(attendantIds, contactIds))) {
    logger.warn("event.update.rejected", { eventId, reason: "invalid_attendant" });
    return { error: "One or more selected attendants no longer exist or cannot attend events." };
  }

  const iconId = await resolveEventIconId(submittedIconId);

  if (!iconId) {
    logger.warn("event.update.rejected", {
      eventId,
      reason: "invalid_icon",
    });
    return { error: "Select a valid event icon." };
  }

  const updatedEvent = await withDatabaseLogging(
    "event.update",
    { eventId, iconId, attendantCount: attendantIds.length + contactIds.length },
    () =>
      db.transaction(async (transaction) => {
        const [event] = await transaction
          .update(events)
          .set({
            title,
            startsAt,
            endsAt,
            allDay,
            hidden,
            userId,
            notes,
            iconId,
            updatedAt: new Date(),
          })
          .where(eq(events.id, eventId))
          .returning({ id: events.id });

        if (!event) {
          return null;
        }

        await transaction
          .delete(eventAttendants)
          .where(eq(eventAttendants.eventId, event.id));

        await transaction.delete(eventContacts).where(eq(eventContacts.eventId, event.id));
        await insertAttendance(transaction, event.id, attendantIds, contactIds);

        return event;
      }),
  );

  if (!updatedEvent) {
    logger.warn("event.update.rejected", {
      eventId,
      reason: "not_found",
    });
    return { error: "The event no longer exists." };
  }

  logger.info("event.updated", { eventId: updatedEvent.id });
  revalidateEvent(updatedEvent.id);
  redirect(`/events/${updatedEvent.id}`);
}
