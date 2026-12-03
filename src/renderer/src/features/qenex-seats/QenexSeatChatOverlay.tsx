// biome-ignore-all lint/plugin/no-hardcoded-ui-text: QENEX seat UI strings are not in the i18n catalog yet (tracked debt).
// biome-ignore-all lint/a11y/useKeyWithClickEvents: the seat screenshot is a pointer-coordinate surface; keyboard users drive the seat with the key controls.
import {
  Button,
  CircleAlert,
  ClipboardPaste,
  Input,
  Keyboard,
  Monitor,
  MousePointer2,
  RefreshCw,
  Send,
  Settings,
  X,
} from "@openbot/ui";
import { qenexSeatUrl } from "@openbot/ui/features/browser/qenex-seat-links";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import { browserPort } from "../browser/browser-port";
import type { QenexSeatId } from "./qenex-seat-agents";
import {
  fetchSeatChatShot,
  listSeatChatSeats,
  normalizeSeatChatBase,
  resolveSeatChatConfig,
  SEAT_CHAT_DEFAULT_BASE,
  type SeatChatCommand,
  type SeatChatConfig,
  type SeatChatSeat,
  seatChatPointFromClick,
  sendSeatChatCommand,
} from "./qenex-seat-chat-api";
import type { QenexSeatPayload } from "./qenex-seats-api";
import "./qenex-seat-chat.css";

const SEAT_API_BASE_KEY = "qenex.seatApiBase";
const SEAT_API_TOKEN_KEY = "qenex.seatApiToken";
const REFRESH_MS = 2000;

const SEAT_LABELS: Record<QenexSeatId, string> = {
  cfo: "CFO",
  cos: "Chief of Staff",
  coder: "Coder",
  vpeng: "VP Engineering",
  growth: "Growth",
  legal: "Legal",
  strategist: "Strategist",
};

export interface QenexSeatChatOverlayProps {
  seat: QenexSeatId;
  onClose: () => void;
}

function readStored(key: string): string {
  try {
    return window.localStorage.getItem(key)?.trim() ?? "";
  } catch {
    return "";
  }
}

function writeStored(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function QenexSeatChatOverlay(props: QenexSeatChatOverlayProps) {
  const storedBase = normalizeSeatChatBase(readStored(SEAT_API_BASE_KEY)) ?? SEAT_CHAT_DEFAULT_BASE;
  const storedToken = readStored(SEAT_API_TOKEN_KEY);

  const [base, setBase] = createSignal(storedBase);
  const [token, setToken] = createSignal(storedToken);
  const [baseInput, setBaseInput] = createSignal(storedBase);
  const [tokenInput, setTokenInput] = createSignal(storedToken);
  const [showSettings, setShowSettings] = createSignal(false);
  const [configError, setConfigError] = createSignal<string | null>(null);

  const [seat, setSeat] = createSignal<SeatChatSeat | null>(null);
  const [shotUrl, setShotUrl] = createSignal<string | null>(null);
  const [status, setStatus] = createSignal<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = createSignal<string | null>(null);
  const [lastUpdated, setLastUpdated] = createSignal<number | null>(null);
  const [pending, setPending] = createSignal<SeatChatCommand | null>(null);

  const [typeText, setTypeText] = createSignal("");
  const [keyText, setKeyText] = createSignal("");
  const [snapshot, setSnapshot] = createSignal(false);

  const config = () => resolveSeatChatConfig({ base: base(), token: token() });
  const online = () => seat()?.online === true;
  const label = () => seat()?.display ?? SEAT_LABELS[props.seat] ?? props.seat;
  // Exactly the URL the address bar builds for qenex://<seat>, so the chat and the
  // browser open the same session on the same host instead of two implementations.
  const seatUrl = () => qenexSeatUrl(props.seat);

  async function openDesktop(): Promise<void> {
    try {
      await browserPort().browser.open({ url: seatUrl(), focus: true });
      props.onClose();
      return;
    } catch {
      // Hosts without the desktop bridge still get a tab.
    }
    window.open(seatUrl(), "_blank", "noopener");
  }

  let shotObjectUrl: string | null = null;
  function setShot(url: string | null): void {
    const previous = shotObjectUrl;
    shotObjectUrl = url;
    setShotUrl(url);
    if (previous && previous !== url) URL.revokeObjectURL(previous);
  }

  let stopPolling: (() => void) | undefined;

  function startPolling(cfg: SeatChatConfig): () => void {
    let disposed = false;
    let inFlight = false;
    let shotKey = "";
    const controllers = new Set<AbortController>();

    const run = async (): Promise<void> => {
      if (disposed || inFlight) return;
      inFlight = true;
      const controller = new AbortController();
      controllers.add(controller);
      try {
        const seats = await listSeatChatSeats(cfg, controller.signal);
        if (disposed || controller.signal.aborted) return;
        const match = seats.find((candidate) => candidate.id === props.seat) ?? null;
        setSeat(match);
        setStatus("ready");
        setError(null);
        setLastUpdated(Date.now());
        if (!match?.online) {
          shotKey = "";
          setShot(null);
          return;
        }
        // A browser tab is the live view; only the snapshot needs frames here.
        if (!snapshot()) return;
        // Refetch every tick when the service omits updated_at; otherwise only when it changes.
        const nextKey = `${match.shot}|${match.updatedAt ?? String(Date.now())}`;
        if (nextKey === shotKey) return;
        const url = await fetchSeatChatShot(match, cfg, controller.signal);
        if (disposed || controller.signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        shotKey = nextKey;
        setShot(url);
      } catch (failure) {
        if (disposed || controller.signal.aborted) return;
        setStatus("error");
        setError(failure instanceof Error ? failure.message : "Could not reach the seat service");
      } finally {
        inFlight = false;
        controllers.delete(controller);
      }
    };

    void run();
    const timer = setInterval(() => {
      if (!document.hidden) void run();
    }, REFRESH_MS);

    return () => {
      disposed = true;
      clearInterval(timer);
      for (const controller of controllers) controller.abort();
      controllers.clear();
      shotKey = "";
      setShot(null);
    };
  }

  createEffect(
    () => {
      const cfg = config();
      return cfg ? `${cfg.base}|${cfg.token}|${props.seat}` : null;
    },
    (key) => {
      stopPolling?.();
      stopPolling = undefined;
      const cfg = config();
      if (!key || !cfg) return;
      setStatus("loading");
      stopPolling = startPolling(cfg);
    },
  );

  onCleanup(() => {
    stopPolling?.();
    stopPolling = undefined;
    setShot(null);
  });

  function saveConfig(): void {
    const normalized = normalizeSeatChatBase(baseInput());
    if (!normalized) {
      setConfigError("Enter a valid http(s) base URL.");
      return;
    }
    const nextToken = tokenInput().trim();
    if (!nextToken) {
      setConfigError("Enter the seat API token.");
      return;
    }
    if (!writeStored(SEAT_API_BASE_KEY, normalized) || !writeStored(SEAT_API_TOKEN_KEY, nextToken)) {
      setConfigError("Could not save connection settings on this computer.");
      return;
    }
    setBase(normalized);
    setToken(nextToken);
    setConfigError(null);
    setShowSettings(false);
  }

  async function run(command: SeatChatCommand, payload: QenexSeatPayload): Promise<void> {
    const cfg = config();
    if (!cfg || pending() !== null) return;
    setPending(command);
    setError(null);
    try {
      await sendSeatChatCommand(cfg, props.seat, command, payload);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Seat command failed");
    } finally {
      setPending(null);
    }
  }

  function handleImageClick(event: MouseEvent, image: HTMLImageElement): void {
    if (!online()) return;
    const rect = image.getBoundingClientRect();
    void run(
      "click",
      seatChatPointFromClick({
        clientX: event.clientX,
        clientY: event.clientY,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
      }),
    );
  }

  function submitType(): void {
    const text = typeText();
    if (!text) return;
    void run("type", { text });
    setTypeText("");
  }

  async function pasteClipboard(): Promise<void> {
    if (controlsDisabled()) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        setError("Clipboard is empty.");
        return;
      }
      await run("type", { text });
    } catch {
      setError("Clipboard permission denied. Focus the overlay and press Ctrl+V, or paste into the Text field.");
    }
  }

  // Ctrl/Cmd+V anywhere in the overlay (except while typing in an input)
  // sends the clipboard text to the seat, matching a desktop paste.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "v") return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    event.preventDefault();
    void pasteClipboard();
  };
  window.addEventListener("keydown", onKeyDown);
  onCleanup(() => window.removeEventListener("keydown", onKeyDown));

  function submitKey(): void {
    const key = keyText().trim();
    if (!key) return;
    void run("key", { key });
    setKeyText("");
  }

  const controlsDisabled = () => !online() || pending() !== null;
  return (
    <section class="qenex-seat-chat" aria-label={`${label()} desktop`} tabindex={-1}>
      <header class="qenex-seat-chat-header">
        <div class="qenex-seat-chat-title">
          <span class="qenex-seat-chat-dot" data-online={online() ? "true" : "false"} aria-hidden="true" />
          <span class="qenex-seat-chat-name">{label()}</span>
          <Show when={snapshot()}>
            <span class="qenex-seat-chat-mode-label">Snapshot</span>
          </Show>
        </div>
        <div class="qenex-seat-chat-actions">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={snapshot() ? "Back to the desktop" : "Snapshot view"}
            aria-pressed={snapshot() ? "true" : "false"}
            title={snapshot() ? "Back to the desktop" : "Snapshot view"}
            onClick={() => setSnapshot((on) => !on)}
          >
            <Show when={snapshot()} fallback={<MousePointer2 aria-hidden="true" />}>
              <Monitor aria-hidden="true" />
            </Show>
          </Button>
          <Show when={snapshot()}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Refresh snapshot"
              title="Refresh"
              disabled={status() === "loading"}
              onClick={() => {
                stopPolling?.();
                const cfg = config();
                if (cfg) stopPolling = startPolling(cfg);
              }}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          </Show>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Desktop options"
            title="Desktop options"
            aria-expanded={showSettings() ? "true" : "false"}
            onClick={() => setShowSettings((shown) => !shown)}
          >
            <Settings aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Close desktop"
            title="Close"
            onClick={props.onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </header>

      <Show when={showSettings()}>
        <div class="qenex-seat-chat-sheet">
          <p class="qenex-seat-chat-note">
            The desktop opens in a browser tab. These settings are only used for the seat's status and the snapshot
            view.
          </p>
          <div class="qenex-seat-chat-fields">
            <label class="qenex-seat-chat-field">
              <span class="qenex-seat-chat-label">Base URL</span>
              <Input
                aria-label="Seat service base URL"
                placeholder={SEAT_CHAT_DEFAULT_BASE}
                value={baseInput()}
                onInput={(event) => setBaseInput(event.currentTarget.value)}
              />
            </label>
            <label class="qenex-seat-chat-field">
              <span class="qenex-seat-chat-label">Token</span>
              <Input
                type="password"
                aria-label="Seat service token"
                placeholder="Seat API token"
                autocomplete="off"
                value={tokenInput()}
                onInput={(event) => setTokenInput(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveConfig();
                  }
                }}
              />
            </label>
          </div>
          <div class="qenex-seat-chat-sheet-actions">
            <Show when={configError()}>
              {(message) => (
                <span class="qenex-seat-chat-error" role="alert">
                  {message()}
                </span>
              )}
            </Show>
            <Button type="button" variant="secondary" size="sm" onClick={saveConfig}>
              Save
            </Button>
          </div>
        </div>
      </Show>

      <div class="qenex-seat-chat-stage">
        <Show
          when={snapshot()}
          fallback={
            <div class="qenex-seat-chat-launch">
              <span class="qenex-seat-chat-launch-icon" aria-hidden="true">
                <Monitor />
              </span>
              <p class="qenex-seat-chat-launch-title">Open {label()}'s desktop</p>
              <p class="qenex-seat-chat-launch-note">
                Opens in a browser tab as <span class="qenex-seat-chat-kbd">qenex://{props.seat}</span> — the same
                session, with native mouse, keyboard and clipboard. It keeps running when you switch chats.
              </p>
              <div class="qenex-seat-chat-launch-actions">
                <Button type="button" variant="default" size="default" onClick={() => void openDesktop()}>
                  Open desktop
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSnapshot(true)}>
                  View a snapshot instead
                </Button>
              </div>
            </div>
          }
        >
          <Show
            when={shotUrl()}
            fallback={
              <div class="qenex-seat-chat-empty">
                <Monitor aria-hidden="true" />
                <span>
                  {status() === "error" ? "Seat service unreachable" : online() ? "Loading snapshot…" : "Seat offline"}
                </span>
              </div>
            }
          >
            {(url) => (
              <img
                class="qenex-seat-chat-shot"
                src={url()}
                alt={`${label()} desktop snapshot`}
                onClick={(event) => handleImageClick(event, event.currentTarget)}
              />
            )}
          </Show>
        </Show>
      </div>

      <Show when={snapshot()}>
        <div class="qenex-seat-chat-tray">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={controlsDisabled()}
            onClick={() => void pasteClipboard()}
            title="Paste clipboard text into the seat"
            aria-label="Paste clipboard text"
          >
            <ClipboardPaste aria-hidden="true" />
          </Button>
          <Input
            class="qenex-seat-chat-tray-input"
            aria-label={`Text to type on ${label()}`}
            placeholder="Type to the seat"
            value={typeText()}
            disabled={controlsDisabled()}
            onInput={(event) => setTypeText(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitType();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={controlsDisabled() || !typeText()}
            onClick={submitType}
            aria-label="Send typed text"
          >
            <Keyboard aria-hidden="true" />
          </Button>
          <Input
            class="qenex-seat-chat-tray-key"
            aria-label={`Key to send to ${label()}`}
            placeholder="Key"
            value={keyText()}
            disabled={controlsDisabled()}
            onInput={(event) => setKeyText(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitKey();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={controlsDisabled() || !keyText().trim()}
            onClick={submitKey}
            aria-label="Send key"
          >
            <Send aria-hidden="true" />
          </Button>
          <Show when={lastUpdated()}>
            {(at) => <span class="qenex-seat-chat-stamp">{new Date(at()).toLocaleTimeString()}</span>}
          </Show>
        </div>
      </Show>

      <Show when={error() && (snapshot() || showSettings())}>
        {(message) => (
          <div class="qenex-seat-chat-errorbar" role="alert">
            <CircleAlert aria-hidden="true" />
            <span>{message()}</span>
          </div>
        )}
      </Show>
    </section>
  );
}
