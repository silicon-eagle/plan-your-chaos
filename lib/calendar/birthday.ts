import { parseDateKey } from "./utils";

export function birthdayInCalendarYear(birthday: string, year: number) {
  if (year < Number(birthday.slice(0, 4)) || year > 9999) return null;
  const prefix = String(year).padStart(4, "0");
  const monthDay = birthday.slice(5);
  return parseDateKey(`${prefix}-${monthDay}`)
    ?? (monthDay === "02-29" ? parseDateKey(`${prefix}-02-28`) : null);
}

export function nextBirthday(birthday: string, today: Date) {
  const year = Math.max(today.getFullYear(), Number(birthday.slice(0, 4)));
  const date = birthdayInCalendarYear(birthday, year);
  const dayStart = new Date(today);
  dayStart.setHours(0, 0, 0, 0);
  return date && date >= dayStart ? date : birthdayInCalendarYear(birthday, year + 1);
}
