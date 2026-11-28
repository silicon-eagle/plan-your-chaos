CREATE TABLE "contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"phone" text,
	"email" text,
	"user_id" integer,
	CONSTRAINT "contacts_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "event_contacts" (
	"event_id" integer NOT NULL,
	"contact_id" integer NOT NULL,
	CONSTRAINT "event_contacts_event_id_contact_id_pk" PRIMARY KEY("event_id","contact_id")
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_contacts" ADD CONSTRAINT "event_contacts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_contacts" ADD CONSTRAINT "event_contacts_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_contacts_contact_id_idx" ON "event_contacts" USING btree ("contact_id");
--> statement-breakpoint
INSERT INTO "contacts" ("name", "user_id")
SELECT "name", "id" FROM "users" WHERE "role_id" = 3;
--> statement-breakpoint
INSERT INTO "event_contacts" ("event_id", "contact_id")
SELECT a."event_id", c."id" FROM "event_attendants" a
JOIN "contacts" c ON c."user_id" = a."user_id";
--> statement-breakpoint
DELETE FROM "event_attendants" a USING "contacts" c
WHERE a."user_id" = c."user_id";