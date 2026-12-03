/** The QENEX seat fleet addressable through the seat service. */
export type QenexSeatId = "cos" | "growth" | "vpeng" | "legal" | "cfo" | "coder" | "strategist";

export const QENEX_SEAT_IDS: readonly QenexSeatId[] = ["cos", "growth", "vpeng", "legal", "cfo", "coder", "strategist"];

interface AgentIdentity {
  id?: unknown;
  name?: unknown;
  title?: unknown;
}

/**
 * Exact role tokens only. Tokenising on non-alphanumerics keeps "cos" from matching inside
 * words such as "cost" while still resolving ids like `agent-cfo` or `agent-cpo-cto`.
 */
const TOKEN_ALIASES: Readonly<Record<string, QenexSeatId>> = {
  cfo: "cfo",
  cos: "cos",
  legal: "legal",
  gc: "legal",
  growth: "growth",
  cro: "growth",
  coder: "coder",
  cpo: "coder",
  cto: "coder",
  // Corporate roles resolve to the seat that owns the mailbox: COO is the
  // financial seat (agent-cfo-coo), CEO is the Chief of Staff.
  coo: "cfo",
  ceo: "cos",
  vpeng: "vpeng",
  // 2026-12-03: the infra/ops bot is presented as "Operational" in the roster
  // and its seat is vpeng (registry: aliases seat:vpeng, bot:Operational).
  // Without these aliases the agent matched no seat and therefore got no
  // desktop button at all.
  ops: "vpeng",
  operational: "vpeng",
  strategist: "strategist",
};

/** Unambiguous multi-word role hints, checked before token aliases. */
const PHRASE_ALIASES: ReadonlyArray<readonly [RegExp, QenexSeatId]> = [
  [/\bchief\s+of\s+staff\b/, "cos"],
  [/\bgeneral\s+counsel\b/, "legal"],
  [/\bchief\s+financial\s+officer\b/, "cfo"],
  [/\bchief\s+revenue\s+officer\b/, "growth"],
  [/\bchief\s+technology\s+officer\b/, "coder"],
  [/\bchief\s+product\s+officer\b/, "coder"],
  [/\bchief\s+technology\s+and\s+product\s+officer\b/, "coder"],
  [/\bvp[\s-]+eng\b/, "vpeng"],
  [/\b(?:vp|vice\s+president)\s+(?:of\s+)?engineering\b/, "vpeng"],
  [/\bchief\s+operating\s+officer\b/, "cfo"],
  [/\bhead\s+of\s+operations\b/, "cfo"],
];

function text(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function tokens(value: string): string[] {
  return value.split(/[^a-z0-9]+/).filter(Boolean);
}

function seatFromTokens(value: string): QenexSeatId | null {
  for (const token of tokens(value)) {
    const seat = TOKEN_ALIASES[token];
    if (seat) return seat;
  }
  return null;
}

function seatFromPhrases(value: string): QenexSeatId | null {
  for (const [pattern, seat] of PHRASE_ALIASES) {
    if (pattern.test(value)) return seat;
  }
  return null;
}

/**
 * Map a chat agent to its QENEX seat, or null when the agent is not one of the seat roles.
 *
 * Conservative by design: only exact role tokens (after tokenising on punctuation) and a few
 * unambiguous role phrases match. An arbitrary substring never maps an agent to a seat.
 */
export function seatIdForAgent(agent: AgentIdentity | null | undefined): QenexSeatId | null {
  if (!agent) return null;
  const id = text(agent.id);
  const name = text(agent.name);
  const title = text(agent.title);

  // Explicit agent ids win: `agent-cfo`, `cfo`, `agent-cpo-cto`, ...
  const fromId = seatFromTokens(id);
  if (fromId) return fromId;

  // Names and titles must be exact tokens or match a known phrase.
  for (const value of [name, title]) {
    const seat = seatFromPhrases(value) ?? seatFromTokens(value);
    if (seat) return seat;
  }
  return null;
}
