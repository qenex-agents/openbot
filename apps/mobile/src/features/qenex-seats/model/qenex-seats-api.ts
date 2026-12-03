import { isBoolean, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";

export const QENEX_SEATS_DEFAULT_BASE_URL = "http://10.100.0.1:8139";

export interface QenexSeatClientConfig {
  baseUrl: string;
  token: string;
}

export interface QenexSeat {
  id: string;
  display: string;
  online: boolean;
  shot: string;
  updatedAt: string | null;
}

export type QenexSeatControl =
  | { type: "click"; x: number; y: number }
  | { type: "type"; text: string }
  | { type: "key"; key: string };

function invalidResponse(): never {
  throw new Error("Invalid seats response");
}

export function normalizedBaseUrl(value: string): string {
  const raw = value.trim() || QENEX_SEATS_DEFAULT_BASE_URL;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid base URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Invalid base URL scheme");
  if (parsed.username || parsed.password) throw new Error("Credentials in base URL");
  return raw.replace(/\/+$/, "");
}

function authHeaders(config: QenexSeatClientConfig, json = false): Record<string, string> {
  if (!config.token) throw new Error("Missing access token");
  return {
    "X-QENEX-Token": config.token,
    ...(json ? { "Content-Type": "application/json" } : { Accept: "application/json" }),
  };
}

function requireStatus(response: Response): void {
  if (!response.ok) throw new Error(`Seat API returned ${response.status}`);
}

function decodeSeats(value: unknown): QenexSeat[] {
  if (!isDynamicRecord(value) || !Array.isArray(value.seats)) return invalidResponse();
  return value.seats.map((item: unknown) => {
    if (
      !isDynamicRecord(item) ||
      !isString(item.id) ||
      !isString(item.display) ||
      !isBoolean(item.online) ||
      !isString(item.shot)
    )
      return invalidResponse();
    return {
      id: item.id,
      display: item.display,
      online: item.online,
      shot: item.shot,
      updatedAt: isString(item.updated_at) ? item.updated_at : null,
    };
  });
}

export async function readQenexSeats(config: QenexSeatClientConfig, signal?: AbortSignal): Promise<QenexSeat[]> {
  const response = await fetch(`${normalizedBaseUrl(config.baseUrl)}/api/v1/seats`, {
    headers: authHeaders(config),
    signal,
  });
  requireStatus(response);
  return decodeSeats(await response.json());
}

export async function postQenexSeatControl(
  config: QenexSeatClientConfig,
  seatId: string,
  control: QenexSeatControl,
  signal?: AbortSignal,
): Promise<void> {
  const body =
    control.type === "click"
      ? { x: control.x, y: control.y }
      : control.type === "type"
        ? { text: control.text }
        : { key: control.key };
  const response = await fetch(
    `${normalizedBaseUrl(config.baseUrl)}/api/v1/seats/${encodeURIComponent(seatId)}/${control.type}`,
    {
      method: "POST",
      headers: authHeaders(config, true),
      body: JSON.stringify(body),
      signal,
    },
  );
  requireStatus(response);
}

export function seatShotUri(seat: QenexSeat, config: QenexSeatClientConfig): string {
  if (/^https?:\/\//iu.test(seat.shot)) return seat.shot;
  return `${normalizedBaseUrl(config.baseUrl)}/${seat.shot.replace(/^\/+/u, "")}`;
}

export function seatImageSource(seat: QenexSeat, config: QenexSeatClientConfig, version: number) {
  return {
    uri: seatShotUri(seat, config),
    headers: config.token ? { "X-QENEX-Token": config.token } : undefined,
    cacheKey: `${seat.updatedAt ?? ""}-${version}`,
  };
}
