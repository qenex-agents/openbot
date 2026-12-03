import { Button, Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useState } from "react";
import { View } from "react-native";
import { SheetFormField } from "@/shared/components/sheet-form-field";
import { useText } from "@/shared/lib/text";
import { normalizedBaseUrl, QENEX_SEATS_DEFAULT_BASE_URL } from "../model/qenex-seats-api";
import { QENEX_SEATS_TEXT } from "../model/qenex-seats-text";

export function SeatConfigForm({
  baseUrl,
  hasToken,
  onSave,
  onCancel,
}: {
  baseUrl: string;
  hasToken: boolean;
  onSave: (baseUrl: string, token: string) => Promise<void>;
  onCancel: () => void;
}) {
  const { t, sourceText } = useText();
  const [foreground] = useThemeColor(["foreground"]);
  const [baseDraft, setBaseDraft] = useState(baseUrl);
  const [tokenDraft, setTokenDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    try {
      normalizedBaseUrl(baseDraft);
    } catch {
      setError(sourceText(QENEX_SEATS_TEXT.invalidUrl));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(baseDraft, tokenDraft);
      setTokenDraft("");
      onCancel();
    } catch {
      setError(sourceText(QENEX_SEATS_TEXT.saveFailed));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="gap-3">
      <SheetFormField
        label={t("mobile.server.customProviders.baseUrl")}
        placeholder={QENEX_SEATS_DEFAULT_BASE_URL}
        value={baseDraft}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onChangeText={(value) => {
          setBaseDraft(value);
          setError(null);
        }}
      />
      <SheetFormField
        label={sourceText(QENEX_SEATS_TEXT.tokenLabel)}
        placeholder={hasToken ? sourceText(QENEX_SEATS_TEXT.savedToken) : sourceText(QENEX_SEATS_TEXT.tokenPlaceholder)}
        secureTextEntry
        value={tokenDraft}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        onChangeText={(value) => {
          setTokenDraft(value);
          setError(null);
        }}
      />
      {error ? (
        <Typography.Paragraph type="body-xs" accessibilityRole="alert" className="text-danger-text">
          {error}
        </Typography.Paragraph>
      ) : (
        <Typography.Paragraph type="body-xs" className="text-text-secondary">
          {sourceText(QENEX_SEATS_TEXT.tokenHint)}
        </Typography.Paragraph>
      )}
      <View className="flex-row gap-2">
        <Button variant="secondary" size="sm" isDisabled={saving} onPress={onCancel}>
          <Button.Label>{t("common.cancel")}</Button.Label>
        </Button>
        <Button size="sm" isDisabled={saving} onPress={() => void save()}>
          <Button.Label>{saving ? t("common.saving") : t("common.save")}</Button.Label>
        </Button>
      </View>
      {saving ? <Spinner size="sm" color={String(foreground)} /> : null}
    </View>
  );
}
