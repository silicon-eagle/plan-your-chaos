import "server-only";

import { asc } from "drizzle-orm";
import { db } from "@/db";
import { icons } from "@/db/schema";
import { readerCanSeeIcon, type EventViewer } from "./visibility";

export type EventIconOption = {
  id: number;
  name: string;
  fileName: string;
};

export async function getVisibleIconOptions(
  viewer: EventViewer,
): Promise<EventIconOption[]> {
  const query = db
    .select({
      id: icons.id,
      name: icons.name,
      fileName: icons.fileName,
    })
    .from(icons);

  if (viewer.role !== "Reader") {
    return query.orderBy(asc(icons.name));
  }

  return query
    .where(readerCanSeeIcon(viewer.id, icons.id))
    .orderBy(asc(icons.name));
}
