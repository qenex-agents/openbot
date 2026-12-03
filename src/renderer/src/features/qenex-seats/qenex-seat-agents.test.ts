import { describe, expect, it } from "vitest";
import { seatIdForAgent } from "./qenex-seat-agents";

describe("seatIdForAgent", () => {
  it("maps the Operational bot to vpeng", () => {
    // Roster name is "Operational"; registry says seat:vpeng for this bot.
    expect(seatIdForAgent({ name: "Operational" })).toBe("vpeng");
    expect(seatIdForAgent({ id: "agent-operational" })).toBe("vpeng");
    expect(seatIdForAgent({ name: "Ops" })).toBe("vpeng");
  });

  it("tolerates a hyphenated VP-Eng title", () => {
    expect(seatIdForAgent({ name: "Operational", title: "QENEX VP-Eng / Ops" })).toBe("vpeng");
    expect(seatIdForAgent({ title: "QENEX VP Engineering / Ops" })).toBe("vpeng");
  });

  it("keeps the other seats where they were", () => {
    expect(seatIdForAgent({ name: "Financial", title: "QENEX CFO/COO" })).toBe("cfo");
    expect(seatIdForAgent({ name: "COO" })).toBe("cfo");
    expect(seatIdForAgent({ name: "CEO" })).toBe("cos");
    expect(seatIdForAgent({ name: "Chief", title: "QENEX Chief of Staff" })).toBe("cos");
    expect(seatIdForAgent({ id: "agent-cfo-coo" })).toBe("cfo");
    expect(seatIdForAgent({ name: "Coder", title: "QENEX CPO/CTO" })).toBe("coder");
    expect(seatIdForAgent({ name: "Growth", title: "QENEX CRO / Growth" })).toBe("growth");
    expect(seatIdForAgent({ name: "Legal", title: "QENEX General Counsel" })).toBe("legal");
    expect(seatIdForAgent({ name: "Strategist" })).toBe("strategist");
  });

  it("does not invent a seat for unrelated agents", () => {
    expect(seatIdForAgent({ name: "Hermes" })).toBeNull();
    expect(seatIdForAgent({ name: "QENEX X Agent", title: "QENEX X / Twitter agent" })).toBeNull();
    expect(seatIdForAgent({ id: "agent-81aeea04-b1f7-40c2-94b4-2c0ceafe9e51" })).toBeNull();
    expect(seatIdForAgent(null)).toBeNull();
  });
});
