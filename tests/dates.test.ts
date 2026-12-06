import { describe, expect, it } from "vitest";
import { endOfDayInTimeZone, startOfDayInTimeZone, startOfMonthInTimeZone } from "@/lib/dates";

const TZ = "America/Argentina/Buenos_Aires";

describe("time zone helpers", () => {
  it("maps the start of an Argentina day to 03:00 UTC", () => {
    expect(startOfDayInTimeZone("2026-12-06", TZ).toISOString()).toBe(
      "2026-12-06T03:00:00.000Z",
    );
  });

  it("maps the end of an Argentina day to the next day at 02:59:59.999 UTC", () => {
    expect(endOfDayInTimeZone("2026-12-06", TZ).toISOString()).toBe(
      "2026-12-07T02:59:59.999Z",
    );
  });

  it("computes the first instant of the current month in the business time zone", () => {
    const reference = new Date("2026-12-15T12:00:00Z");
    expect(startOfMonthInTimeZone(TZ, reference).toISOString()).toBe(
      "2026-12-01T03:00:00.000Z",
    );
  });
});
