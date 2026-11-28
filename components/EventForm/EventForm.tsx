"use client";

import { useActionState, useId, useState } from "react";
import { EventIconPicker } from "@/components/EventIconPicker/EventIconPicker";
import { PixelButton } from "@/components/PixelButton/PixelButton";
import { UserAvatar } from "@/components/UserAvatar/UserAvatar";
import type { EventIcon as EventIconData } from "@/lib/events/icons";
import { USER_ROLE_IDS } from "@/lib/auth/roles";
import type { EventFormState } from "@/app/(authenticated)/events/form-state";
import styles from "@/app/(authenticated)/events/events.module.css";

type EventFormValues = {
  title: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  hidden: boolean;
  userId: number;
  notes: string;
  attendantIds: number[];
  contactIds: number[];
  iconId: number;
};

type EventFormProps = {
  action: (
    state: EventFormState,
    formData: FormData,
  ) => Promise<EventFormState>;
  initialDate: string;
  users: {
    id: number;
    name: string;
    roleId: number;
  }[];
  contacts?: { id: number; name: string }[];
  activeUserId: number;
  icons: EventIconData[];
  defaultIconId: number;
  initialValues?: EventFormValues;
  submitLabel?: string;
};

const initialEventFormState: EventFormState = {
  error: null,
};

type DateTimeFieldProps = {
  id: string;
  label: string;
  name: string;
  value: string;
  allDay: boolean;
  fixedTime: string;
  onChange: (value: string) => void;
};

function DateTimeField({
  id,
  label,
  name,
  value,
  allDay,
  fixedTime,
  onChange,
}: DateTimeFieldProps) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.dateTimeField}>
        <input
          className={styles.input}
          id={id}
          type={allDay ? "date" : "datetime-local"}
          name={allDay ? undefined : name}
          value={allDay ? value.split("T")[0] : value}
          onChange={(event) =>
            onChange(
              allDay
                ? `${event.currentTarget.value}T${fixedTime}`
                : event.currentTarget.value,
            )
          }
          required
        />
      </div>
      {allDay && (
        <>
          <input
            className={styles.input}
            type="time"
            aria-label={`${label} time`}
            value={fixedTime}
            readOnly
          />
          <input
            type="hidden"
            name={name}
            value={`${value.split("T")[0]}T${fixedTime}`}
          />
        </>
      )}
    </div>
  );
}

export function EventForm({
  action,
  initialDate,
  users,
  contacts = [],
  activeUserId,
  icons,
  defaultIconId,
  initialValues,
  submitLabel = "Create event",
}: EventFormProps) {
  const [state, formAction, isPending] = useActionState(
    action,
    initialEventFormState,
  );
  const [selectedIconId, setSelectedIconId] = useState(
    initialValues?.iconId ?? defaultIconId,
  );
  const [allDay, setAllDay] = useState(initialValues?.allDay ?? false);
  const [showOtherAttendees, setShowOtherAttendees] = useState(false);
  const otherAttendeesId = useId();
  const [startsAt, setStartsAt] = useState(
    initialValues?.startsAt ?? `${initialDate}T09:00`,
  );
  const [endsAt, setEndsAt] = useState(
    initialValues?.endsAt ?? `${initialDate}T10:00`,
  );
  const selectedIcon =
    icons.find((icon) => icon.id === selectedIconId) ?? icons[0];
  const owners = users.filter((user) => user.roleId === USER_ROLE_IDS.User);
  const attendants = users.filter((user) => user.roleId === USER_ROLE_IDS.User);
  const initialOwnerId = initialValues?.userId ?? activeUserId;
  const selectedOwnerExists = owners.some(({ id }) => id === initialOwnerId);
  const contactNameCounts = new Map<string, number>();
  for (const contact of contacts) {
    const name = contact.name.toLowerCase();
    contactNameCounts.set(name, (contactNameCounts.get(name) ?? 0) + 1);
  }

  if (!selectedIcon) {
    throw new Error("No event icons are available");
  }

  return (
    <form className={styles.form} action={formAction}>
      <label className={styles.field}>
        <span className={styles.label}>Title</span>
        <input
          className={styles.input}
          name="title"
          defaultValue={initialValues?.title}
          required
        />
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Organiser</span>
        <select
          className={styles.input}
          name="userId"
          defaultValue={selectedOwnerExists ? initialOwnerId : ""}
          required
        >
          <option value="" disabled>Select an organiser</option>
          {owners.map((user) => (
            <option value={user.id} key={user.id}>{user.name}</option>
          ))}
        </select>
      </label>

      <EventIconPicker
        id="event-icon"
        icons={icons}
        selectedIconId={selectedIcon.id}
        onSelect={setSelectedIconId}
      />
      <input type="hidden" name="iconId" value={selectedIcon.id} readOnly />

      <DateTimeField
        id="event-start"
        label="Starts"
        name="startsAt"
        value={startsAt}
        allDay={allDay}
        fixedTime="00:00"
        onChange={(value) => {
          setStartsAt(value);
          const endDate = new Date(`${value}Z`);

          if (!allDay && !Number.isNaN(endDate.getTime())) {
            endDate.setUTCHours(endDate.getUTCHours() + 1);
            setEndsAt(endDate.toISOString().slice(0, 16));
          }
        }}
      />

      <DateTimeField
        id="event-end"
        label="Ends"
        name="endsAt"
        value={endsAt}
        allDay={allDay}
        fixedTime="23:59"
        onChange={setEndsAt}
      />

      <label className={styles.checkbox}>
        <input
          type="checkbox"
          name="allDay"
          checked={allDay}
          onChange={(event) => setAllDay(event.currentTarget.checked)}
        />
        <span>All day</span>
      </label>

      <label className={styles.checkbox}>
        <input
          type="checkbox"
          name="hidden"
          defaultChecked={initialValues?.hidden}
        />
        <span>Hidden from readers</span>
      </label>

      <label className={styles.field}>
        <span className={styles.label}>Notes</span>
        <textarea
          className={styles.input}
          name="notes"
          defaultValue={initialValues?.notes}
        />
      </label>

      <fieldset className={styles.attendants}>
        <legend className={styles.label}>Attendants</legend>
        <div className={styles.attendantList}>
          {attendants.map((user) => (
            <label className={styles.attendant} key={user.id}>
              <input
                type="checkbox"
                name="attendantIds"
                value={user.id}
                defaultChecked={
                  initialValues
                    ? initialValues.attendantIds.includes(user.id)
                    : user.id === activeUserId
                }
              />
              <UserAvatar
                name={user.name}
                decorative
              />
              <span>{user.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {contacts.length > 0 && (
        <div className={styles.otherAttendees}>
          <PixelButton
            type="button"
            aria-expanded={showOtherAttendees}
            aria-controls={otherAttendeesId}
            onClick={() => setShowOtherAttendees(!showOtherAttendees)}
          >
            {showOtherAttendees ? "Hide other attendees" : "Show other attendees"}
          </PixelButton>
          <div id={otherAttendeesId} hidden={!showOtherAttendees}>
            <fieldset className={styles.attendants}>
              <legend className={styles.label}>Other attendees</legend>
              <div className={styles.attendantList}>
                {contacts.map((contact) => {
                  const duplicate = (contactNameCounts.get(contact.name.toLowerCase()) ?? 0) > 1;
                  return (
                    <div className={styles.contactOption} key={contact.id}>
                      <label className={styles.attendant}>
                        <input
                          type="checkbox"
                          name="contactIds"
                          value={contact.id}
                          aria-label={duplicate ? `${contact.name}, contact #${contact.id}` : undefined}
                          defaultChecked={initialValues?.contactIds.includes(contact.id) ?? false}
                        />
                        <UserAvatar name={contact.name} decorative />
                        <span>{contact.name}</span>
                      </label>
                      {duplicate && (
                        <a href={`/contacts/${contact.id}`} target="_blank" rel="noopener noreferrer"
                          aria-label={`View contact #${contact.id} (opens in a new tab)`}
                        >
                          Contact #{contact.id} ↗
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </div>
      )}

      {state.error && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}

      <PixelButton
        className={styles.submit}
        type="submit"
        disabled={isPending}
      >
        {isPending ? "Saving..." : submitLabel}
      </PixelButton>
    </form>
  );
}
