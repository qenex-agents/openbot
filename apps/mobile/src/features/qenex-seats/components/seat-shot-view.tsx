import { Image } from "expo-image";
import { Typography } from "heroui-native";
import { useState } from "react";
import { type GestureResponderEvent, Pressable } from "react-native";
import { useText } from "@/shared/lib/text";
import { type QenexSeat, type QenexSeatClientConfig, seatImageSource } from "../model/qenex-seats-api";
import { QENEX_SEATS_TEXT } from "../model/qenex-seats-text";

export function SeatShotView({
  seat,
  config,
  version,
  onPressPoint,
}: {
  seat: QenexSeat;
  config: QenexSeatClientConfig;
  version: number;
  onPressPoint: (point: { x: number; y: number }) => void;
}) {
  const { t, sourceText } = useText();
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);

  const press = (event: GestureResponderEvent) => {
    if (!natural || !viewport || natural.width <= 0 || natural.height <= 0) return;
    const scale = Math.min(viewport.width / natural.width, viewport.height / natural.height);
    if (scale <= 0) return;
    const drawnWidth = natural.width * scale;
    const drawnHeight = natural.height * scale;
    const left = (viewport.width - drawnWidth) / 2;
    const top = (viewport.height - drawnHeight) / 2;
    const x = (event.nativeEvent.locationX - left) / scale;
    const y = (event.nativeEvent.locationY - top) / scale;
    if (x < 0 || y < 0 || x > natural.width || y > natural.height) return;
    onPressPoint({ x: Math.round(x), y: Math.round(y) });
  };

  return (
    <Pressable
      accessibilityLabel={t("mobile.server.remoteDesktop.screen", { name: seat.display })}
      accessibilityHint={sourceText(QENEX_SEATS_TEXT.tapHint)}
      accessible
      className="flex-1 items-center justify-center overflow-hidden bg-background"
      onLayout={(event) =>
        setViewport({
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        })
      }
      onPress={press}
    >
      {failed ? (
        <Typography.Paragraph align="center" className="px-6 text-grouped-secondary">
          {sourceText(QENEX_SEATS_TEXT.shotFailed)}
        </Typography.Paragraph>
      ) : (
        <Image
          accessible={false}
          accessibilityElementsHidden
          cachePolicy="memory-disk"
          contentFit="contain"
          source={seatImageSource(seat, config, version)}
          style={{ width: "100%", height: "100%" }}
          transition={160}
          onError={() => setFailed(true)}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0) setNatural({ width: source.width, height: source.height });
          }}
        />
      )}
    </Pressable>
  );
}
