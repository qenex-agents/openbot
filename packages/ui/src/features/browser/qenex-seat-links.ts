/**
 * QENEX seats inside the in-app browser.
 *
 * Each seat runs its own desktop and serves it as noVNC on the WireGuard
 * interface, so a seat opens as an ordinary browser tab with native mouse,
 * keyboard and clipboard. The address form is `qenex://<seat>`.
 */

export const QENEX_SEAT_VNC_HOST = "10.100.0.1";

const SEAT_PORTS = {
  cos: 6080,
  growth: 6081,
  vpeng: 6082,
  legal: 6083,
  cfo: 6084,
  coder: 6085,
  strategist: 6086,
} as const;

export type QenexSeatId = keyof typeof SEAT_PORTS;

const SEAT_IDS: readonly QenexSeatId[] = ["cos", "growth", "vpeng", "legal", "cfo", "coder", "strategist"];

const SEAT_LABELS: Record<QenexSeatId, string> = {
  cos: "Chief of Staff",
  growth: "Growth",
  vpeng: "VP Engineering",
  legal: "Legal",
  cfo: "CFO",
  coder: "Coder",
  strategist: "Strategist",
};

export interface QenexSeatLink {
  id: QenexSeatId;
  label: string;
  /** What the user types into the address bar. */
  address: string;
  /** Where the tab actually goes. */
  url: string;
}

export function isQenexSeatId(value: string): value is QenexSeatId {
  return Object.hasOwn(SEAT_PORTS, value);
}

export function qenexSeatUrl(seat: QenexSeatId, host: string = QENEX_SEAT_VNC_HOST): string {
  // `resize=remote` asks the seat's X server to adopt the tab's own size, so the
  // desktop is rendered at native resolution: crisp text, no scaling, no scrolling.
  // The seats run Xvnc (TigerVNC), which honours SetDesktopSize; a seat that has
  // fallen back to Xvfb + x11vnc simply keeps its own size instead of resizing.
  const params = new URLSearchParams({
    autoconnect: "1",
    resize: "remote",
    reconnect: "1",
    reconnect_delay: "1000",
    show_dot: "0",
  });
  return `http://${host}:${SEAT_PORTS[seat]}/vnc.html?${params.toString()}`;
}

export const QENEX_SEAT_LINKS: readonly QenexSeatLink[] = SEAT_IDS.map((id) => ({
  id,
  label: SEAT_LABELS[id],
  address: `qenex://${id}`,
  url: qenexSeatUrl(id),
}));

const SEAT_ADDRESS = /^qenex:(?:\/\/)?([^/\s]+)(?:\/([^/\s?#]+))?\/?$/i;

/**
 * Accepts `qenex://cos`, `qenex:cos` and `qenex://10.100.0.1/cos`. Returns
 * undefined for anything else so the address bar falls through to its normal
 * URL-or-search handling.
 */
export function qenexSeatFromAddress(value: string): { seat: QenexSeatId; host: string } | undefined {
  const match = SEAT_ADDRESS.exec(value.trim());
  if (!match) return undefined;
  const first = (match[1] ?? "").toLowerCase();
  const second = match[2]?.toLowerCase();
  if (second) return isQenexSeatId(second) ? { seat: second, host: first } : undefined;
  return isQenexSeatId(first) ? { seat: first, host: QENEX_SEAT_VNC_HOST } : undefined;
}

/**
 * Seats to offer while the user is typing a `qenex:` address. Undefined means
 * the text is not a seat query at all.
 */
export function qenexSeatMatches(typed: string): QenexSeatLink[] | undefined {
  const match = /^qenex:(?:\/\/)?(.*)$/i.exec(typed.trim());
  if (!match) return undefined;
  const rest = (match[1] ?? "").trim();
  const seatFilter = rest.includes("/") ? rest.slice(rest.lastIndexOf("/") + 1) : rest;
  const needle = seatFilter.toLowerCase();
  if (!needle) return [...QENEX_SEAT_LINKS];
  return QENEX_SEAT_LINKS.filter((link) => link.id.startsWith(needle) || link.label.toLowerCase().includes(needle));
}
