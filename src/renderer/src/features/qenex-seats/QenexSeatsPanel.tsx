// biome-ignore-all lint/plugin/no-hardcoded-ui-text: QENEX seat UI strings are not in the i18n catalog yet (tracked debt).
// biome-ignore-all lint/a11y/useKeyWithClickEvents: the seat screenshot is a pointer-coordinate surface; keyboard users drive the seat with the key controls.
import {
  ArrowLeft,
  Badge,
  Button,
  CircleAlert,
  Heading,
  Input,
  Keyboard,
  Monitor,
  MousePointer2,
  RefreshCw,
  Send,
  SettingsSection,
  Spinner,
  Text,
} from "@openbot/ui";
import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { seatPointFromClick } from "./qenex-seats-api";
import { createQenexSeatsStore } from "./qenex-seats-store";

export function QenexSeatsPanel() {
  const seats = createQenexSeatsStore();
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [typeText, setTypeText] = createSignal("");
  const [keyText, setKeyText] = createSignal("");

  // Solid 2.x has no onMount; this effect body runs once on the client.
  let started = false;
  createEffect(
    () => undefined,
    () => {
      if (started) return;
      started = true;
      seats.start();
    },
  );
  onCleanup(seats.stop);

  const selected = () => seats.state.seats.find((seat) => seat.id === selectedId()) ?? null;

  function handleSeatClick(event: MouseEvent, image: HTMLImageElement): void {
    const seat = selected();
    if (!seat) return;
    const rect = image.getBoundingClientRect();
    void seats.click(
      seat.id,
      seatPointFromClick({
        clientX: event.clientX,
        clientY: event.clientY,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
      }),
    );
  }

  function submitText(): void {
    const seat = selected();
    const text = typeText();
    if (!seat || !text) return;
    void seats.typeText(seat.id, text);
    setTypeText("");
  }

  function submitKey(): void {
    const seat = selected();
    const key = keyText().trim();
    if (!seat || !key) return;
    void seats.sendKey(seat.id, key);
    setKeyText("");
  }

  return (
    <SettingsSection
      title="QENEX Seats"
      description="Monitor and control the QENEX desktop seats from this computer."
      actions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!seats.configured || seats.state.status === "loading"}
          onClick={() => void seats.refresh()}
        >
          <RefreshCw aria-hidden="true" />
          Refresh
        </Button>
      }
    >
      <Show
        when={seats.configured}
        fallback={
          <div class="qenex-seats-notice" role="status">
            <CircleAlert aria-hidden="true" />
            <div>
              <Text variant="caption" tone="muted">
                Token not configured. Set <code>window.openbot.qenexSeatToken</code> or the{" "}
                <code>VITE_QENEX_SEAT_TOKEN</code> build variable, then restart the app. No request is sent until a
                token is available.
              </Text>
            </div>
          </div>
        }
      >
        <Show when={seats.state.error}>
          {(error) => (
            <div class="qenex-seats-notice" role="alert">
              <CircleAlert aria-hidden="true" />
              <Text variant="caption" tone="muted">
                {error()}
              </Text>
            </div>
          )}
        </Show>

        <Show
          when={selected()}
          fallback={
            <>
              <Show when={seats.state.status === "loading" && seats.state.seats.length === 0}>
                <div class="qenex-seats-loading">
                  <Spinner size="sm" label="Loading seats" />
                  <Text variant="caption" tone="muted">
                    Loading seats…
                  </Text>
                </div>
              </Show>
              <div class="qenex-seats-grid">
                <For each={seats.state.seats}>
                  {(seat) => (
                    <Button
                      type="button"
                      variant="outline"
                      class="qenex-seats-card"
                      aria-label={`Open ${seat.display} seat`}
                      onClick={() => setSelectedId(seat.id)}
                    >
                      <span class="qenex-seats-thumb">
                        <Show
                          when={seats.state.shots[seat.id]?.url}
                          fallback={
                            <span class="qenex-seats-thumb-empty">
                              <Monitor aria-hidden="true" />
                            </span>
                          }
                        >
                          {(url) => <img src={url()} alt={`${seat.display} desktop`} loading="lazy" />}
                        </Show>
                      </span>
                      <span class="qenex-seats-card-footer">
                        <Text variant="caption">{seat.display}</Text>
                        <Badge variant={seat.online ? "success-light" : "warning-light"}>
                          {seat.online ? "Online" : "Offline"}
                        </Badge>
                      </span>
                    </Button>
                  )}
                </For>
              </div>
              <Show when={seats.state.seats.length === 0 && seats.state.status === "ready"}>
                <Text variant="caption" tone="muted">
                  No seats were returned by the QENEX seat service.
                </Text>
              </Show>
            </>
          }
        >
          {(seat) => (
            <div class="qenex-seats-focus">
              <div class="qenex-seats-focus-header">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Back to all seats"
                  onClick={() => setSelectedId(null)}
                >
                  <ArrowLeft aria-hidden="true" />
                  All seats
                </Button>
                <Heading as="h4" size="sm" tone="secondary">
                  {seat().display}
                </Heading>
                <Badge variant={seat().online ? "success-light" : "warning-light"}>
                  {seat().online ? "Online" : "Offline"}
                </Badge>
              </div>

              <div class="qenex-seats-shot">
                <Show
                  when={seats.state.shots[seat().id]?.url}
                  fallback={
                    <div class="qenex-seats-shot-empty">
                      <Monitor aria-hidden="true" />
                      <Text variant="caption" tone="muted">
                        {seat().online ? "Waiting for a screenshot…" : "This seat is offline."}
                      </Text>
                    </div>
                  }
                >
                  {(url) => (
                    <img
                      class="qenex-seats-shot-image"
                      src={url()}
                      alt={`${seat().display} desktop. Click to click at that point.`}
                      onClick={(event) => handleSeatClick(event, event.currentTarget)}
                    />
                  )}
                </Show>
              </div>

              <Text variant="caption" tone="muted">
                Click the screenshot to send a click at that coordinate.
              </Text>

              <div class="qenex-seats-controls">
                <div class="qenex-seats-control">
                  <Input
                    aria-label={`Text to type on ${seat().display}`}
                    placeholder="Text to type"
                    value={typeText()}
                    disabled={!seat().online}
                    onInput={(event) => setTypeText(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        submitText();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!seat().online || !typeText() || seats.isBusy(seat().id, "type")}
                    onClick={submitText}
                  >
                    <Keyboard aria-hidden="true" />
                    Type
                  </Button>
                </div>
                <div class="qenex-seats-control">
                  <Input
                    aria-label={`Key to send to ${seat().display}`}
                    placeholder="Key (e.g. Enter)"
                    value={keyText()}
                    disabled={!seat().online}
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
                    disabled={!seat().online || !keyText().trim() || seats.isBusy(seat().id, "key")}
                    onClick={submitKey}
                  >
                    <Send aria-hidden="true" />
                    Key
                  </Button>
                </div>
              </div>

              <Text variant="caption" tone="muted">
                <MousePointer2 aria-hidden="true" /> Control is sent to host seat {seat().id}.
              </Text>
            </div>
          )}
        </Show>
      </Show>
    </SettingsSection>
  );
}
