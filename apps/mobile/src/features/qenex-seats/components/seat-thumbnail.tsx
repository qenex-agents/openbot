import { Image } from "expo-image";
import { Typography } from "heroui-native";
import { useState } from "react";
import { View } from "react-native";
import { type QenexSeat, type QenexSeatClientConfig, seatImageSource } from "../model/qenex-seats-api";

const THUMB_HEIGHT = 116;

export function SeatThumbnail({
  seat,
  config,
  version,
}: {
  seat: QenexSeat;
  config: QenexSeatClientConfig;
  version: number;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <View className="overflow-hidden rounded-t-grouped bg-grouped" style={{ height: THUMB_HEIGHT }}>
      {failed ? (
        <View className="flex-1 items-center justify-center">
          <Typography.Paragraph type="body-sm" className="text-grouped-secondary">
            —
          </Typography.Paragraph>
        </View>
      ) : (
        <Image
          accessible={false}
          accessibilityElementsHidden
          cachePolicy="memory-disk"
          contentFit="cover"
          source={seatImageSource(seat, config, version)}
          style={{ width: "100%", height: "100%" }}
          transition={160}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}
