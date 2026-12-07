import { describe, expect, it } from "vitest";
import {
  cupToUsd,
  formatMoney,
  formatPriceFromCup,
  moneyToInput,
  moneyToNumber,
  parseMoney,
  priceInputToCup,
  roundMoney,
  usdToCup,
} from "@/lib/money";

describe("parseMoney", () => {
  it("parses plain numbers and decimals", () => {
    expect(moneyToNumber(parseMoney(120))).toBe(120);
    expect(moneyToNumber(parseMoney(0.5))).toBe(0.5);
  });

  it("parses Argentine and dot decimal formats", () => {
    expect(moneyToNumber(parseMoney("120000,50"))).toBe(120000.5);
    expect(moneyToNumber(parseMoney("120.000,50"))).toBe(120000.5);
    expect(moneyToNumber(parseMoney("120000.50"))).toBe(120000.5);
  });

  it("returns 0 for empty or invalid input", () => {
    expect(moneyToNumber(parseMoney(""))).toBe(0);
    expect(moneyToNumber(parseMoney("abc"))).toBe(0);
  });
});

describe("currency conversion", () => {
  it("converts CUP to USD and back", () => {
    expect(moneyToNumber(cupToUsd(400, 400))).toBe(1);
    expect(moneyToNumber(usdToCup(1, 400))).toBe(400);
  });

  it("guards against invalid exchange rates", () => {
    expect(moneyToNumber(cupToUsd(400, 0))).toBe(0);
    expect(moneyToNumber(usdToCup(1, -1))).toBe(0);
  });

  it("normalizes USD input to CUP", () => {
    expect(moneyToNumber(priceInputToCup(10, "USD", 400))).toBe(4000);
    expect(moneyToNumber(priceInputToCup(10, "CUP", 400))).toBe(10);
  });

  it("formats CUP as USD when requested", () => {
    expect(formatPriceFromCup(400, "USD", 400)).toContain("1");
  });

  it("formats inputs and rounded money", () => {
    expect(moneyToInput(1200)).toBe("1200.00");
    expect(moneyToNumber(roundMoney("10.999"))).toBe(11);
    expect(formatMoney(12500.5, "CUP")).toContain("12.500,50");
  });
});
