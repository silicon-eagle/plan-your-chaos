ALTER TABLE "contacts" ADD COLUMN "birthday" date;--> statement-breakpoint
INSERT INTO "icons" ("name", "file_name")
SELECT name, file_name FROM (VALUES
  ('Birthday Cake', 'birthday-cake'),
  ('Poké Ball', 'pokeball')
) AS choices(name, file_name)
WHERE NOT EXISTS (SELECT 1 FROM "icons" WHERE "icons"."name" = choices.name);