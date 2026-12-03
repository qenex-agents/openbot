import { Typography } from "heroui-native";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { Pressable, View } from "react-native";
import { useCSSVariable } from "uniwind";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { MIRROR_IN_RTL } from "@/shared/lib/text-direction";
import type { QenexSeat, QenexSeatClientConfig } from "../model/qenex-seats-api";
import { SeatThumbnail } from "./seat-thumbnail";

export function SeatCard({
  seat,
  config,
  version,
  width,
  onOpen,
}: {
  seat: QenexSeat;
  config: QenexSeatClientConfig;
  version: number;
  width?: number;
  onOpen: (seatId: string) => void;
}) {
  const { t } = useText();
  const [secondary, control] = useCSSVariable(["--openbot-text-grouped-secondary", "--openbot-bg-control"]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={seat.display}
      accessibilityHint={t("common.open")}
      className="overflow-hidden rounded-grouped bg-grouped"
      style={({ pressed }) => ({ width, backgroundColor: pressed ? String(control) : undefined })}
      onPress={() => {
        void haptics.impact("soft");
        onOpen(seat.id);
      }}
    >
      <SeatThumbnail seat={seat} config={config} version={version} />
      <View className="min-h-14 flex-row items-center gap-3 px-3 py-2.5">
        <View className={`size-2.5 shrink-0 rounded-full ${seat.online ? "bg-success" : "bg-muted"}`} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Typography.Paragraph numberOfLines={1} className="font-semibold">
            {seat.display}
          </Typography.Paragraph>
          <Typography.Paragraph type="body-xs" className="text-grouped-secondary">
            {seat.online ? t("mobile.workspace.status.online") : t("mobile.workspace.status.offline")}
          </Typography.Paragraph>
        </View>
        <ChevronRight color={String(secondary)} size={18} strokeWidth={1.8} style={MIRROR_IN_RTL} />
      </View>
    </Pressable>
  );
}
