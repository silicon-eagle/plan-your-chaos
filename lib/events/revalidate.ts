import { revalidatePath } from "next/cache";

export function revalidateEvent(eventId: number) {
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/edit`);
  revalidatePath("/events");
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/day/[date]", "page");
  revalidatePath("/updates");
}
