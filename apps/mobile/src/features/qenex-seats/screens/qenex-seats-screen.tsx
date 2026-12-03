import { router } from "expo-router";
import { Button, Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { SeatCard } from "../components/seat-card";
import { SeatConfigForm } from "../components/seat-config-form";
import { type QenexSeat, type QenexSeatClientConfig, readQenexSeats } from "../model/qenex-seats-api";
import { useQenexSeatsConfig } from "../model/qenex-seats-config";
import { QENEX_SEATS_TEXT } from "../model/qenex-seats-text";

const GRID_GAP = 16;
const GRID_BREAKPOINT = 640;

export function QenexSeatsScreen() {
  const { t, sourceText, errorMessage } = useText();
  const { width } = useWindowDimensions();
  const [foreground] = useThemeColor(["foreground"]);
  const config = useQenexSeatsConfig();
  const [seats, setSeats] = useState<QenexSeat[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [configShown, setConfigShown] = useState(false);

  useEffect(() => {
    void config.load();
  }, [config.load]);

  useEffect(() => {
    if (!config.ready) return;
    if (!config.token) {
      setSeats([]);
      setPhase("error");
      setError(sourceText(QENEX_SEATS_TEXT.configRequired));
      return;
    }
    const controller = new AbortController();
    let active = true;
    setPhase("loading");
    setError(null);
    readQenexSeats({ baseUrl: config.baseUrl, token: config.token }, controller.signal)
      .then((list) => {
        if (!active) return;
        setSeats(list);
        setPhase("ready");
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return;
        setSeats([]);
        setPhase("error");
        setError(errorMessage(cause, sourceText(QENEX_SEATS_TEXT.loadFailed)));
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [config.ready, config.baseUrl, config.token, sourceText, errorMessage]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);
  const openSeat = useCallback((seatId: string) => {
    router.push({ pathname: "/qenex-seats/[seatId]", params: { seatId } });
  }, []);
  const saveConfig = useCallback(
    async (baseUrl: string, token: string) => {
      await config.save(baseUrl, token);
      refresh();
    },
    [config.save, refresh],
  );

  const clientConfig: QenexSeatClientConfig = { baseUrl: config.baseUrl, token: config.token };
  const columns = width >= GRID_BREAKPOINT ? 2 : 1;
  const cardWidth = columns === 2 ? Math.floor((width - GRID_GAP * 3) / 2) : undefined;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-5 px-4 pb-safe-offset-5 pt-5"
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
    >
      <View className="gap-1">
        <Typography.Heading type="h3" accessibilityRole="header">
          {sourceText(QENEX_SEATS_TEXT.title)}
        </Typography.Heading>
        <Typography.Paragraph type="body-sm" className="text-grouped-secondary">
          {sourceText(QENEX_SEATS_TEXT.connectionHint)}
        </Typography.Paragraph>
      </View>

      <View className="flex-row items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onPress={() => {
            void haptics.selection();
            setConfigShown((shown) => !shown);
          }}
        >
          <Button.Label>
            {configShown ? sourceText(QENEX_SEATS_TEXT.hideConfig) : sourceText(QENEX_SEATS_TEXT.configure)}
          </Button.Label>
        </Button>
        <Button variant="ghost" size="sm" isDisabled={!config.token || phase === "loading"} onPress={refresh}>
          <Button.Label>{sourceText(QENEX_SEATS_TEXT.refresh)}</Button.Label>
        </Button>
      </View>

      {configShown ? (
        <SeatConfigForm
          baseUrl={config.baseUrl}
          hasToken={config.hasToken}
          onSave={saveConfig}
          onCancel={() => setConfigShown(false)}
        />
      ) : null}

      {!config.ready || phase === "loading" ? (
        <View className="min-h-32 items-center justify-center gap-3">
          <Spinner size="md" color={String(foreground)} />
          <Typography.Paragraph type="body-sm" className="text-grouped-secondary">
            {t("common.loading")}
          </Typography.Paragraph>
        </View>
      ) : null}

      {config.ready && phase === "error" ? (
        <View className="gap-3 rounded-grouped bg-grouped p-4">
          <Typography.Paragraph className="text-danger-text">{error}</Typography.Paragraph>
          <Button size="sm" variant="secondary" onPress={refresh}>
            <Button.Label>{t("common.retry")}</Button.Label>
          </Button>
        </View>
      ) : null}

      {config.ready && phase === "ready" && seats.length === 0 ? (
        <View className="min-h-32 items-center justify-center px-4">
          <Typography.Paragraph align="center" className="text-grouped-secondary">
            {sourceText(QENEX_SEATS_TEXT.empty)}
          </Typography.Paragraph>
        </View>
      ) : null}

      {config.ready && phase === "ready" && seats.length > 0 ? (
        <View className={columns === 2 ? "flex-row flex-wrap gap-4" : "gap-3"}>
          {seats.map((seat) => (
            <SeatCard
              key={seat.id}
              seat={seat}
              config={clientConfig}
              version={nonce}
              width={cardWidth}
              onOpen={openSeat}
            />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
