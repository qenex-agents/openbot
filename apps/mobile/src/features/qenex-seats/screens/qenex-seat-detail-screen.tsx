import { useLocalSearchParams } from "expo-router";
import { Button, Input, Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { SeatShotView } from "../components/seat-shot-view";
import { postQenexSeatControl, type QenexSeat, type QenexSeatControl, readQenexSeats } from "../model/qenex-seats-api";
import { useQenexSeatsConfig } from "../model/qenex-seats-config";
import { QENEX_SEATS_TEXT } from "../model/qenex-seats-text";

const NOTICE_MS = 2_400;

export function QenexSeatDetailScreen() {
  const { seatId } = useLocalSearchParams<{ seatId: string }>();
  const { t, sourceText, errorMessage } = useText();
  const insets = useSafeAreaInsets();
  const [foreground] = useThemeColor(["foreground"]);
  const config = useQenexSeatsConfig();
  const [seat, setSeat] = useState<QenexSeat | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [version, setVersion] = useState(0);
  const [typed, setTyped] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const controllers = useRef(new Set<AbortController>());

  useEffect(() => {
    void config.load();
  }, [config.load]);

  useEffect(
    () => () => {
      for (const controller of controllers.current) controller.abort();
      controllers.current.clear();
    },
    [],
  );

  useEffect(() => {
    if (!config.ready) return;
    if (!config.token) {
      setPhase("error");
      setNotice(sourceText(QENEX_SEATS_TEXT.configRequired));
      return;
    }
    const controller = new AbortController();
    let active = true;
    setPhase("loading");
    readQenexSeats({ baseUrl: config.baseUrl, token: config.token }, controller.signal)
      .then((list) => {
        if (!active) return;
        const found = list.find((item) => item.id === seatId);
        if (!found) {
          setPhase("error");
          setNotice(sourceText(QENEX_SEATS_TEXT.notFound));
          return;
        }
        setSeat(found);
        setPhase("ready");
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return;
        setPhase("error");
        setNotice(errorMessage(cause, sourceText(QENEX_SEATS_TEXT.loadFailed)));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [config.ready, config.baseUrl, config.token, seatId, sourceText, errorMessage]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const send = useCallback(
    async (control: QenexSeatControl, fallback: string): Promise<boolean> => {
      if (!config.token || !seatId) {
        setNotice(sourceText(QENEX_SEATS_TEXT.configRequired));
        return false;
      }
      const controller = new AbortController();
      controllers.current.add(controller);
      setSending(true);
      try {
        await postQenexSeatControl(
          { baseUrl: config.baseUrl, token: config.token },
          seatId,
          control,
          controller.signal,
        );
        return true;
      } catch (cause: unknown) {
        if (!controller.signal.aborted) setNotice(errorMessage(cause, fallback));
        return false;
      } finally {
        controllers.current.delete(controller);
        setSending(false);
      }
    },
    [config.baseUrl, config.token, seatId, sourceText, errorMessage],
  );

  const clickSeat = useCallback(
    (point: { x: number; y: number }) => {
      if (sending) return;
      void haptics.impact("soft");
      void send({ type: "click", ...point }, sourceText(QENEX_SEATS_TEXT.clickFailed));
    },
    [send, sending, sourceText],
  );

  const typeText = useCallback(async () => {
    if (!typed) return;
    const sent = await send({ type: "type", text: typed }, sourceText(QENEX_SEATS_TEXT.typeFailed));
    if (sent) setTyped("");
  }, [send, sourceText, typed]);

  const sendKey = useCallback(
    (key: string) => {
      void haptics.selection();
      void send({ type: "key", key }, sourceText(QENEX_SEATS_TEXT.keyFailed));
    },
    [send, sourceText],
  );

  const keys = [
    { key: "Enter", label: sourceText(QENEX_SEATS_TEXT.keyEnter) },
    { key: "Escape", label: t("mobile.server.remoteDesktop.keyEscape") },
    { key: "Tab", label: t("mobile.server.remoteDesktop.keyTab") },
    { key: "ArrowLeft", label: t("mobile.server.remoteDesktop.keyLeft") },
    { key: "ArrowUp", label: t("mobile.server.remoteDesktop.keyUp") },
    { key: "ArrowDown", label: t("mobile.server.remoteDesktop.keyDown") },
    { key: "ArrowRight", label: t("mobile.server.remoteDesktop.keyRight") },
  ];

  const clientConfig = { baseUrl: config.baseUrl, token: config.token };

  return (
    <View className="flex-1 bg-background">
      <View className="gap-2 bg-sheet px-4 pb-3" style={{ paddingTop: insets.top }}>
        <View className="min-h-10 flex-row items-center justify-between gap-3">
          <Typography.Heading type="h4" numberOfLines={1}>
            {seat?.display ?? seatId ?? ""}
          </Typography.Heading>
          <Button
            size="sm"
            variant="ghost"
            isDisabled={!config.token || phase === "loading"}
            onPress={() => {
              setNotice(null);
              setVersion((value) => value + 1);
            }}
          >
            <Button.Label>{sourceText(QENEX_SEATS_TEXT.refresh)}</Button.Label>
          </Button>
        </View>
        {notice ? (
          <Typography.Paragraph type="body-sm" accessibilityLiveRegion="polite" className="text-grouped-secondary">
            {notice}
          </Typography.Paragraph>
        ) : null}
      </View>

      {!config.ready || phase === "loading" ? (
        <View className="flex-1 items-center justify-center gap-3">
          <Spinner size="md" color={String(foreground)} />
          <Typography.Paragraph type="body-sm" className="text-grouped-secondary">
            {t("common.loading")}
          </Typography.Paragraph>
        </View>
      ) : null}

      {config.ready && phase === "error" ? (
        <View className="flex-1 items-center justify-center px-6">
          <Typography.Paragraph align="center" className="text-grouped-secondary">
            {notice ?? sourceText(QENEX_SEATS_TEXT.loadFailed)}
          </Typography.Paragraph>
        </View>
      ) : null}

      {config.ready && phase === "ready" && seat ? (
        <>
          <SeatShotView seat={seat} config={clientConfig} version={version} onPressPoint={clickSeat} />
          <View className="gap-2 bg-sheet px-4 pt-3" style={{ paddingBottom: insets.bottom }}>
            <View className="flex-row items-center gap-2">
              <Input
                accessibilityLabel={sourceText(QENEX_SEATS_TEXT.typeText)}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={sourceText(QENEX_SEATS_TEXT.typePlaceholder)}
                returnKeyType="send"
                value={typed}
                variant="primary"
                className="min-h-10 min-w-0 flex-1 bg-grouped"
                editable={!sending}
                onChangeText={setTyped}
                onSubmitEditing={() => void typeText()}
              />
              <Button size="sm" isDisabled={sending || typed.length === 0} onPress={() => void typeText()}>
                <Button.Label>{sourceText(QENEX_SEATS_TEXT.sendText)}</Button.Label>
              </Button>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View className="flex-row gap-2 pb-1">
                {keys.map((entry) => (
                  <Button
                    key={entry.key}
                    size="sm"
                    variant="secondary"
                    isDisabled={sending}
                    onPress={() => sendKey(entry.key)}
                  >
                    <Button.Label>{entry.label}</Button.Label>
                  </Button>
                ))}
              </View>
            </ScrollView>
          </View>
        </>
      ) : null}
    </View>
  );
}
