import { describe, expect, it } from "vitest";
import {
  centsToInput,
  cupCentsToUsdCents,
  formatPriceFromCup,
  percentFromCents,
  priceInputToCupCents,
  toCents,
  usdCentsToCupCents,
} from "@/lib/money";

describe("toCents", () => {
  it("parses plain numbers", () => {
    expect(toCents(120)).toBe(12000);
    expect(toCents(0.5)).toBe(50);
  });

  it("parses Argentine and dot decimal formats", () => {
    expect(toCents("120000,50")).toBe(12000050);
    expect(toCents("120.000,50")).toBe(12000050);
    expect(toCents("120000.50")).toBe(12000050);
  });

  it("returns 0 for empty or invalid input", () => {
    expect(toCents("")).toBe(0);
    expect(toCents("abc")).toBe(0);
  });
});

describe("currency conversion", () => {
  it("converts CUP cents to USD cents and back", () => {
    expect(cupCentsToUsdCents(40000, 400)).toBe(100);
    expect(usdCentsToCupCents(100, 400)).toBe(40000);
  });

  it("guards against invalid exchange rates", () => {
    expect(cupCentsToUsdCents(40000, 0)).toBe(0);
    expect(usdCentsToCupCents(100, -1)).toBe(0);
  });

  it("normalizes USD input to CUP cents", () => {
    expect(priceInputToCupCents(1000, "USD", 400)).toBe(400000);
    expect(priceInputToCupCents(1000, "CUP", 400)).toBe(1000);
  });

  it("formats CUP cents as USD when requested", () => {
    expect(formatPriceFromCup(40000, "USD", 400)).toContain("1");
  });

  it("formats inputs and percentages", () => {
    expect(centsToInput(120000)).toBe("1200");
    expect(centsToInput(100, "USD")).toBe("1.00");
    expect(percentFromCents(1000, 250)).toBe(25);
    expect(percentFromCents(0, 250)).toBe(0);
  });
});
