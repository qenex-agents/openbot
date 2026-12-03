/** Verified seat service address; overridable per computer from the per-chat desktop panel. */
export const DEFAULT_SEAT_API_BASE = "http://10.100.0.1:8139";

export const SEAT_API_BASE_KEY = "qenex.seatApiBase";
export const SEAT_API_TOKEN_KEY = "qenex.seatApiToken";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Accept only absolute http(s) origins so a typo cannot point requests somewhere unexpected. */
export function normalizeSeatApiBase(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function seatApiBaseOverride(): string | null {
  try {
    return normalizeSeatApiBase(storage()?.getItem(SEAT_API_BASE_KEY));
  } catch {
    return null;
  }
}

export function seatApiTokenOverride(): string | null {
  try {
    const raw = storage()?.getItem(SEAT_API_TOKEN_KEY)?.trim();
    return raw ? raw : null;
  } catch {
    return null;
  }
}

/**
 * Persist the base URL override. An empty value clears the override so the verified default applies.
 * Returns false when a non-empty value is not a valid http(s) URL.
 */
export function setSeatApiBase(value: string): boolean {
  const raw = value.trim();
  if (!raw) {
    try {
      storage()?.removeItem(SEAT_API_BASE_KEY);
    } catch {
      // Storage may be unavailable; the verified default still applies.
    }
    return true;
  }
  const normalized = normalizeSeatApiBase(raw);
  if (!normalized) return false;
  try {
    storage()?.setItem(SEAT_API_BASE_KEY, normalized);
  } catch {
    return false;
  }
  return true;
}

/** Persist the token override. An empty value clears it (host injection may still supply one). */
export function setSeatApiToken(value: string): void {
  const raw = value.trim();
  try {
    if (raw) storage()?.setItem(SEAT_API_TOKEN_KEY, raw);
    else storage()?.removeItem(SEAT_API_TOKEN_KEY);
  } catch {
    // Storage may be unavailable; callers fall back to host/env tokens.
  }
}
