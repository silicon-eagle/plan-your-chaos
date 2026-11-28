export type EventFormData = {
  title: string;
  startsAt: Date;
  endsAt: Date;
  allDay: boolean;
  hidden: boolean;
  userId: number;
  notes: string | null;
  attendantIds: number[];
  contactIds: number[];
  iconId: FormDataEntryValue | null;
};

type ParseEventFormDataResult =
  | { data: EventFormData }
  | { error: string };

function getString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function validDatabaseId(id: number) {
  return Number.isInteger(id) && id > 0 && id <= 2_147_483_647;
}

export function parseEventFormData(
  formData: FormData,
): ParseEventFormDataResult {
  const title = getString(formData, "title");
  const startsAt = new Date(getString(formData, "startsAt"));
  const endsAt = new Date(getString(formData, "endsAt"));
  const allDay = formData.get("allDay") === "on";
  const notes = getString(formData, "notes") || null;
  const userId = Number(getString(formData, "userId"));
  const attendantIds = formData
    .getAll("attendantIds")
    .map((value) => Number(value));
  const contactIds = formData.getAll("contactIds").map(Number);

  if (
    !title ||
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    !attendantIds.every(validDatabaseId) ||
    !contactIds.every(validDatabaseId)
  ) {
    return {
      error: "Title, start, end, and attendants must be valid.",
    };
  }

  if (allDay) {
    startsAt.setHours(0, 0, 0, 0);
    endsAt.setHours(23, 59, 0, 0);
  }

  if (startsAt >= endsAt) {
    return { error: "The event must end after it starts." };
  }

  if (!validDatabaseId(userId)) {
    return { error: "Select a valid organiser." };
  }

  return {
    data: {
      title,
      startsAt,
      endsAt,
      allDay,
      hidden: formData.get("hidden") === "on",
      userId,
      notes,
      attendantIds: [...new Set(attendantIds)],
      contactIds: [...new Set(contactIds)],
      iconId: formData.get("iconId"),
    },
  };
}
