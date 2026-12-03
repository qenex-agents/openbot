import { createStore, onCleanup } from "solid-js";
import {
  fetchSeatShot,
  fetchSeats,
  type QenexSeat,
  type QenexSeatAction,
  type QenexSeatPayload,
  qenexSeatToken,
  type SeatClickPoint,
  seatShotUrl,
  sendSeatAction,
} from "./qenex-seats-api";

const REFRESH_MS = 3000;

interface SeatShot {
  url: string;
  key: string;
}

export interface QenexSeatsState {
  seats: QenexSeat[];
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  lastUpdated: number | null;
  shots: Record<string, SeatShot>;
  pending: Record<string, boolean>;
}

export interface QenexSeatsStoreOptions {
  /** Restrict polling and screenshot fetches to one seat (per-chat desktop panel). */
  seatId?: string | undefined;
}

export function createQenexSeatsStore(options: QenexSeatsStoreOptions = {}) {
  const seatFilter = options.seatId;
  const [state, setState] = createStore<QenexSeatsState>({
    seats: [],
    status: "idle",
    error: null,
    lastUpdated: null,
    shots: {},
    pending: {},
  });
  let timer: ReturnType<typeof setInterval> | undefined;
  let started = false;
  let disposed = false;
  let inFlight = false;
  const active = new Set<AbortController>();

  // Credentials are read per request so a token saved from the per-chat panel takes effect
  // without recreating the store.
  const token = () => qenexSeatToken();
  const shotKey = (seat: QenexSeat) => `${seat.shot}|${seat.updatedAt ?? ""}`;
  const busyKey = (id: string, action: QenexSeatAction) => `${id}:${action}`;

  async function loadShots(seats: QenexSeat[]): Promise<void> {
    const currentToken = token();
    if (!currentToken) return;
    for (const seat of seats) {
      if (!seat.online || !seatShotUrl(seat)) continue;
      const key = shotKey(seat);
      if (state.shots[seat.id]?.key === key) continue;
      const controller = new AbortController();
      active.add(controller);
      try {
        const url = await fetchSeatShot(seat, currentToken, controller.signal);
        if (disposed || controller.signal.aborted) {
          URL.revokeObjectURL(url);
          continue;
        }
        const previous = state.shots[seat.id];
        setState((current) => {
          current.shots[seat.id] = { url, key };
        });
        if (previous) URL.revokeObjectURL(previous.url);
      } catch {
        // A failed screenshot must not blank the rest of the seat state.
      } finally {
        active.delete(controller);
      }
    }
  }

  async function refresh(): Promise<void> {
    const currentToken = token();
    if (!currentToken || disposed || inFlight) return;
    inFlight = true;
    setState((current) => {
      current.status = "loading";
      current.error = null;
    });
    const controller = new AbortController();
    active.add(controller);
    try {
      const all = await fetchSeats(currentToken, controller.signal);
      if (disposed) return;
      const seats = seatFilter ? all.filter((seat) => seat.id === seatFilter) : all;
      setState((current) => {
        current.seats = seats;
        current.status = "ready";
        current.lastUpdated = Date.now();
      });
      void loadShots(seats);
    } catch (error) {
      if (disposed || controller.signal.aborted) return;
      setState((current) => {
        current.status = "error";
        current.error = error instanceof Error ? error.message : "Could not load seats";
      });
    } finally {
      inFlight = false;
      active.delete(controller);
    }
  }

  function tick(): void {
    if (!document.hidden) void refresh();
  }

  function start(): void {
    if (started || disposed) return;
    started = true;
    document.addEventListener("visibilitychange", tick);
    tick();
    timer = setInterval(tick, REFRESH_MS);
  }

  function stop(): void {
    started = false;
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
    document.removeEventListener("visibilitychange", tick);
    for (const controller of active) controller.abort();
    active.clear();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stop();
    for (const shot of Object.values(state.shots)) URL.revokeObjectURL(shot.url);
    setState((current) => {
      current.shots = {};
    });
  }

  async function act(id: string, action: QenexSeatAction, payload: QenexSeatPayload, label: string): Promise<void> {
    const currentToken = token();
    if (!currentToken || disposed || state.pending[busyKey(id, action)]) return;
    setState((current) => {
      current.pending[busyKey(id, action)] = true;
      current.error = null;
    });
    const controller = new AbortController();
    active.add(controller);
    try {
      await sendSeatAction(id, action, payload, currentToken, controller.signal);
    } catch (error) {
      if (disposed || controller.signal.aborted) return;
      setState((current) => {
        current.error = `${label} failed: ${error instanceof Error ? error.message : "request rejected"}`;
      });
    } finally {
      setState((current) => {
        delete current.pending[busyKey(id, action)];
      });
      active.delete(controller);
    }
  }

  onCleanup(dispose);

  return {
    state,
    configured: token().length > 0,
    refresh,
    start,
    stop: dispose,
    isBusy: (id: string, action: QenexSeatAction) => state.pending[busyKey(id, action)] === true,
    click: (id: string, point: SeatClickPoint) => act(id, "click", { x: point.x, y: point.y }, "Click"),
    typeText: (id: string, text: string) => act(id, "type", { text }, "Type"),
    sendKey: (id: string, key: string) => act(id, "key", { key }, "Key"),
  };
}

export type QenexSeatsStore = ReturnType<typeof createQenexSeatsStore>;
