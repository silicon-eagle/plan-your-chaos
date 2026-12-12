INSERT INTO "contacts" ("name", "user_id", "birthday", "icon_id")
SELECT u."name", u."id", b.birthday, (SELECT "id" FROM "icons" WHERE "file_name" = 'birthday-cake')
FROM (VALUES
  ('veerle', DATE '1994-05-18'),
  ('tim', DATE '1995-01-16')
) AS b(name, birthday)
JOIN "users" u ON lower(u."name") = b.name AND u."role_id" = 2
ON CONFLICT ("user_id") DO UPDATE SET "birthday" = EXCLUDED."birthday";