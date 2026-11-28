ALTER TABLE "contacts" ADD COLUMN "icon_id" integer;--> statement-breakpoint
UPDATE "contacts"
SET "icon_id" = available.ids[1 + floor(random() * cardinality(available.ids))::integer]
FROM (SELECT array_agg("id") AS ids FROM "icons") AS available;
--> statement-breakpoint
ALTER TABLE "contacts" ALTER COLUMN "icon_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_icon_id_icons_id_fk" FOREIGN KEY ("icon_id") REFERENCES "public"."icons"("id") ON DELETE no action ON UPDATE no action;