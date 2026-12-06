import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/**
 * Converts a YYYY-MM-DD calendar day in the business time zone into the UTC
 * instant where that day starts/ends. Prevents off-by-hours report ranges on
 * servers running in UTC.
 */
export function startOfDayInTimeZone(date: string, timeZone: string) {
  return fromZonedTime(`${date}T00:00:00`, timeZone);
}

export function endOfDayInTimeZone(date: string, timeZone: string) {
  return fromZonedTime(`${date}T23:59:59.999`, timeZone);
}

export function startOfMonthInTimeZone(timeZone: string, reference: Date = new Date()) {
  const yearMonth = formatInTimeZone(reference, timeZone, "yyyy-MM");
  return fromZonedTime(`${yearMonth}-01T00:00:00`, timeZone);
}
