import { browserAddressUrl, browserSuggestions } from "@openbot/ui/features/browser/browser-suggestions";
import {
  QENEX_SEAT_LINKS,
  qenexSeatFromAddress,
  qenexSeatMatches,
  qenexSeatUrl,
} from "@openbot/ui/features/browser/qenex-seat-links";
import { describe, expect, it } from "vitest";

const noHistory = { history: [], tabs: [], activeTabId: undefined, completion: undefined } as const;

describe("qenex seat addresses", () => {
  it("resolves the short form to the default WireGuard host", () => {
    expect(qenexSeatFromAddress("qenex://cos")).toEqual({ seat: "cos", host: "10.100.0.1" });
    expect(qenexSeatFromAddress("qenex:cos")).toEqual({ seat: "cos", host: "10.100.0.1" });
  });

  it("accepts an explicit host", () => {
    expect(qenexSeatFromAddress("qenex://10.100.0.42/cfo")).toEqual({ seat: "cfo", host: "10.100.0.42" });
  });

  it("ignores anything that is not a seat", () => {
    expect(qenexSeatFromAddress("qenex://nope")).toBeUndefined();
    expect(qenexSeatFromAddress("https://example.com")).toBeUndefined();
    expect(qenexSeatFromAddress("qenex://")).toBeUndefined();
  });
});

describe("browserAddressUrl", () => {
  it("sends a seat address to its desktop rather than a search", () => {
    expect(browserAddressUrl("qenex://legal")).toBe(qenexSeatUrl("legal"));
    expect(browserAddressUrl("qenex://10.100.0.9/legal")).toBe(qenexSeatUrl("legal", "10.100.0.9"));
  });

  it("leaves ordinary addresses alone", () => {
    expect(browserAddressUrl("example.com")).toBe("https://example.com");
  });
});

describe("browserSuggestions", () => {
  it("lists every seat while the address is just qenex", () => {
    const rows = browserSuggestions({ ...noHistory, typed: "qenex:" });
    expect(rows.map((row) => row.id)).toEqual(QENEX_SEAT_LINKS.map((link) => `qenex:${link.id}`));
    expect(rows[0]?.url).toBe(qenexSeatUrl("cos"));
    expect(rows[0]?.text).toBe("qenex://cos");
  });

  it("narrows to a prefix", () => {
    const rows = browserSuggestions({ ...noHistory, typed: "qenex://cf" });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.title).toBe("CFO desktop");
    expect(rows[0]?.url).toBe(qenexSeatUrl("cfo"));
  });

  it("matches a seat by label", () => {
    const rows = browserSuggestions({ ...noHistory, typed: "qenex:engineering" });
    expect(rows.map((row) => row.id)).toEqual(["qenex:vpeng"]);
  });

  it("does not add a search row for a seat query", () => {
    const rows = browserSuggestions({ ...noHistory, typed: "qenex://cos" });
    expect(rows.some((row) => row.kind === "search")).toBe(false);
  });

  it("keeps the search row for ordinary text", () => {
    const rows = browserSuggestions({ ...noHistory, typed: "qenex seats" });
    expect(rows.some((row) => row.kind === "search")).toBe(true);
  });
});

describe("qenexSeatMatches", () => {
  it("returns undefined for non-seat text", () => {
    expect(qenexSeatMatches("qenex seats")).toBeUndefined();
    expect(qenexSeatMatches("example")).toBeUndefined();
  });
});
