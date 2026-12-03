// biome-ignore-all lint/plugin/no-hardcoded-ui-text: QENEX seat UI strings are not in the i18n catalog yet (tracked debt).
/**
 * Per-chat QENEX seat desktop API.
 *
 * Unlike the settings-panel helper, this module takes the seat service base URL and token as
 * explicit arguments, so a single chat can talk to its own seat without touching build-time or
 * host-injected credentials. Nothing here reads environment configuration.
 */

import { z } from "zod";
import type { QenexSeatPayload } from "./qenex-seats-api";

export const SEAT_CHAT_DEFAULT_BASE = "http://10.100.0.1:8139";

export interface SeatChatConfig {
  /** Normalised http(s) origin, without a trailing slash. */
  base: string;
  token: string;
}

export interface SeatChatSeat {
  id: string;
  display: string;
  online: boolean;
  shot: string;
  updatedAt: string | null;
}

export type SeatChatCommand = "click" | "type" | "key";

export interface SeatChatPoint {
  x: number;
  y: number;
}

const SEAT_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

/** Seat ids are used in a URL path segment, so only a conservative character set is allowed. */
export function isValidSeatChatId(id: string): boolean {
  return SEAT_ID_PATTERN.test(id);
}

/**
 * Normalise a user-entered base URL to an http(s) origin. Returns null for empty, malformed,
 * non-http(s), or credential-bearing URLs so a typo cannot silently target another host.
 */
export function normalizeSeatChatBase(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Combine raw settings into a usable config, or null when either half is missing or invalid. */
export function resolveSeatChatConfig(input: { base: string; token: string }): SeatChatConfig | null {
  const base = normalizeSeatChatBase(input.base);
  const token = input.token.trim();
  if (!base || !token) return null;
  return { base, token };
}

const seatChatSeatSchema = z.object({
  id: z.string(),
  display: z.string(),
  online: z.boolean().optional(),
  shot: z.string(),
  updated_at: z.string().nullish(),
});

const seatChatResponseSchema = z.object({ seats: z.array(z.unknown()) });

/** Parse the seat service response at the boundary; bad entries are dropped, never coerced. */
function parseSeats(value: unknown): SeatChatSeat[] {
  const response = seatChatResponseSchema.safeParse(value);
  if (!response.success) return [];
  const seats: SeatChatSeat[] = [];
  for (const candidate of response.data.seats) {
    const parsed = seatChatSeatSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const id = parsed.data.id;
    const display = parsed.data.display;
    const online = parsed.data.online;
    const shot = parsed.data.shot;
    const updatedAt = parsed.data.updated_at;
    if (!isValidSeatChatId(id)) continue;
    seats.push({
      id,
      display,
      online: online === true,
      shot,
      updatedAt: typeof updatedAt === "string" ? updatedAt : null,
    });
  }
  return seats;
}

function authHeaders(config: SeatChatConfig, json = false): Headers {
  const headers = new Headers();
  headers.set("X-QENEX-Token", config.token);
  headers.set("Accept", json ? "application/json" : "*/*");
  if (json) headers.set("Content-Type", "application/json");
  return headers;
}

async function request(
  config: SeatChatConfig,
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<Response> {
  const response = await fetch(config.base + path, {
    ...init,
    headers: authHeaders(config, init.body !== undefined),
    signal,
  });
  if (!response.ok) throw new Error(`Seat request failed (${response.status})`);
  return response;
}

/** GET /api/v1/seats — the full seat list, used to find this chat's seat entry. */
export async function listSeatChatSeats(config: SeatChatConfig, signal?: AbortSignal): Promise<SeatChatSeat[]> {
  const response = await request(config, "/api/v1/seats", { method: "GET" }, signal);
  return parseSeats(await response.json());
}

/**
 * Resolve the seat's screenshot URL, keeping it on the configured origin and under the seat API
 * path. Returns null when the server advertises an unexpected location.
 */
export function seatChatShotUrl(seat: SeatChatSeat, config: SeatChatConfig): string | null {
  try {
    const url = new URL(seat.shot, `${config.base}/`);
    if (url.origin !== config.base) return null;
    if (!url.pathname.startsWith("/api/v1/seats/")) return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Fetch the screenshot with the token header and return an object URL. Screenshots need the
 * X-QENEX-Token header, so they cannot be used directly as an img src.
 */
export async function fetchSeatChatShot(
  seat: SeatChatSeat,
  config: SeatChatConfig,
  signal?: AbortSignal,
): Promise<string> {
  const url = seatChatShotUrl(seat, config);
  if (!url) throw new Error("Invalid seat screenshot URL");
  const response = await fetch(url, { headers: authHeaders(config), signal });
  if (!response.ok) throw new Error(`Seat screenshot failed (${response.status})`);
  return URL.createObjectURL(await response.blob());
}

/** POST /api/v1/seats/{id}/{action} for click, type, or key. */
export async function sendSeatChatCommand(
  config: SeatChatConfig,
  seatId: string,
  action: SeatChatCommand,
  payload: QenexSeatPayload,
  signal?: AbortSignal,
): Promise<void> {
  if (!isValidSeatChatId(seatId)) throw new Error("Invalid seat id");
  await request(
    config,
    `/api/v1/seats/${encodeURIComponent(seatId)}/${action}`,
    { method: "POST", body: JSON.stringify(payload) },
    signal,
  );
}

/** Map a click on the rendered image back to the screenshot's pixel coordinates. */
export function seatChatPointFromClick(input: {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
  naturalWidth: number;
  naturalHeight: number;
}): SeatChatPoint {
  const width = input.naturalWidth || input.rect.width;
  const height = input.naturalHeight || input.rect.height;
  const clamp = (value: number, max: number) => Math.min(max - 1, Math.max(0, Math.round(value)));
  return {
    x: clamp((input.clientX - input.rect.left) * (width / Math.max(1, input.rect.width)), width),
    y: clamp((input.clientY - input.rect.top) * (height / Math.max(1, input.rect.height)), height),
  };
}
