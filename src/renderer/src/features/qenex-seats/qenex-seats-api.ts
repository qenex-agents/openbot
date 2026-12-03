// biome-ignore-all lint/plugin/no-hardcoded-ui-text: QENEX seat UI strings are not in the i18n catalog yet (tracked debt).
import { z } from "zod";
import { DEFAULT_SEAT_API_BASE, seatApiBaseOverride, seatApiTokenOverride } from "./qenex-seat-config";

const VERIFIED_API_BASE = DEFAULT_SEAT_API_BASE;

export interface QenexSeat {
  id: string;
  display: string;
  online: boolean;
  shot: string;
  updatedAt: string | null;
}

export type QenexSeatAction = "click" | "type" | "key";

export interface SeatClickPoint {
  x: number;
  y: number;
}

/** Body of a seat action POST: a click point, typed text, or one key. */
export type QenexSeatPayload = SeatClickPoint | { text: string } | { key: string };

function configuredBase(): string {
  // A per-computer override saved from the per-chat desktop panel wins over build-time config.
  const stored = seatApiBaseOverride();
  if (stored) return stored;
  const override = import.meta.env.VITE_QENEX_SEATS_API_BASE;
  const value = typeof override === "string" && override.trim() ? override.trim() : VERIFIED_API_BASE;
  try {
    return new URL(value).origin;
  } catch {
    return VERIFIED_API_BASE;
  }
}

/** The effective seat service origin, for display in the per-chat connection settings. */
export function qenexSeatApiBase(): string {
  return configuredBase();
}

/**
 * The token is host-local. A token saved from the per-chat desktop panel comes first, then a
 * host-injected token, then a build-time token. It is always read at call time.
 */
export function qenexSeatToken(): string {
  const stored = seatApiTokenOverride();
  if (stored) return stored;
  const fromHost = window.openbot?.qenexSeatToken;
  if (typeof fromHost === "string" && fromHost.trim()) return fromHost.trim();
  const fromEnv = import.meta.env.VITE_QENEX_SEAT_TOKEN;
  if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
  return "";
}

const seatSchema = z.object({
  id: z.string().min(1),
  display: z.string(),
  online: z.boolean().optional(),
  shot: z.string(),
  updated_at: z.string().nullish(),
});

const seatsResponseSchema = z.object({ seats: z.array(z.unknown()) });

/** Parse the seat service response at the boundary; bad entries are dropped, never coerced. */
function parseSeats(value: unknown): QenexSeat[] {
  const response = seatsResponseSchema.safeParse(value);
  if (!response.success) return [];
  const seats: QenexSeat[] = [];
  for (const candidate of response.data.seats) {
    const parsed = seatSchema.safeParse(candidate);
    if (!parsed.success) continue;
    seats.push({
      id: parsed.data.id,
      display: parsed.data.display,
      online: parsed.data.online === true,
      shot: parsed.data.shot,
      updatedAt: parsed.data.updated_at ?? null,
    });
  }
  return seats;
}

async function request(path: string, token: string, init?: RequestInit, signal?: AbortSignal): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set("X-QENEX-Token", token);
  if (init?.body !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(`${configuredBase()}${path}`, { ...init, headers, signal });
  if (!response.ok) throw new Error(`QENEX Seats request failed (${response.status})`);
  return response;
}

export async function fetchSeats(token: string, signal?: AbortSignal): Promise<QenexSeat[]> {
  const response = await request("/api/v1/seats", token, undefined, signal);
  return parseSeats(await response.json());
}

export function seatShotUrl(seat: QenexSeat): string | null {
  try {
    const base = configuredBase();
    const url = new URL(seat.shot, `${base}/`);
    if (url.origin !== new URL(base).origin || !url.pathname.startsWith("/api/v1/seats/")) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Shots need the token header, so they are fetched into object URLs rather than used as `img.src`. */
export async function fetchSeatShot(seat: QenexSeat, token: string, signal?: AbortSignal): Promise<string> {
  const url = seatShotUrl(seat);
  if (!url) throw new Error("Invalid thumbnail URL");
  const response = await request(url.slice(configuredBase().length), token, undefined, signal);
  return URL.createObjectURL(await response.blob());
}

export async function sendSeatAction(
  id: string,
  action: QenexSeatAction,
  payload: QenexSeatPayload,
  token: string,
  signal?: AbortSignal,
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid seat id");
  await request(
    `/api/v1/seats/${encodeURIComponent(id)}/${action}`,
    token,
    { method: "POST", body: JSON.stringify(payload) },
    signal,
  );
}

/** Map a click on the displayed image back to the screenshot's pixel coordinates. */
export function seatPointFromClick(input: {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
  naturalWidth: number;
  naturalHeight: number;
}): SeatClickPoint {
  const width = input.naturalWidth || input.rect.width;
  const height = input.naturalHeight || input.rect.height;
  const clamp = (value: number, max: number) => Math.min(max - 1, Math.max(0, Math.round(value)));
  return {
    x: clamp((input.clientX - input.rect.left) * (width / Math.max(1, input.rect.width)), width),
    y: clamp((input.clientY - input.rect.top) * (height / Math.max(1, input.rect.height)), height),
  };
}
