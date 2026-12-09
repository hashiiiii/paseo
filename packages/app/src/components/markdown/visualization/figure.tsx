import { useId, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useStableEvent } from "@/hooks/use-stable-event";
import { useFetchQuery } from "@/data/query";
import { HtmlFrame } from "@/html-frame";
import type { HtmlFrameErrorEvent } from "@/html-frame/types";
import { decodeUtf8 } from "@/utils/decode-utf8";
import type { MarkdownImageContext } from "../images";
import { visualizationReadTarget } from "./references";
import { visualizationDocument, visualizationTheme } from "./styles";

const maxBytes = 2 * 1024 * 1024;

interface FigureProps extends MarkdownImageContext {
  path: string;
  codexThreadId?: string;
  title?: string;
  wide?: boolean;
}

function Figure({
  path,
  title,
  wide,
  workspaceRoot,
  serverId,
  client,
  codexThreadId,
  themeCss,
  muted,
}: FigureProps & ReturnType<typeof visualizationTheme>) {
  const { t } = useTranslation();
  const occurrence = useId();
  const [frameError, setFrameError] = useState<string | null>(null);
  const query = useFetchQuery({
    queryKey: ["assistantVisualization", serverId, workspaceRoot, codexThreadId, path, occurrence],
    enabled: Boolean(client && workspaceRoot),
    dataShape: "value",
    immutableWhen: () => true,
    retry: false,
    gcTime: 0,
    queryFn: async () => {
      if (!client || !workspaceRoot) throw new Error(t("panels.file.directoryMissing"));
      const target = visualizationReadTarget(path, workspaceRoot, codexThreadId);
      const file = await client.readFile(target.root, target.path, undefined, maxBytes);
      if (file.size > maxBytes || file.bytes.length > maxBytes)
        throw new Error(t("panels.file.tooLargeToDisplay"));
      if (file.kind !== "text") throw new Error(t("panels.file.binaryPreviewUnavailable"));
      return decodeUtf8(file.bytes);
    },
  });
  const html = useMemo(
    () => (query.data === undefined ? undefined : visualizationDocument(query.data, themeCss)),
    [query.data, themeCss],
  );
  const retry = useStableEvent(() => {
    setFrameError(null);
    void query.refetch();
  });
  const handleFrameError = useStableEvent((event: HtmlFrameErrorEvent) => {
    if (event.type === "load" || event.type === "script" || event.type === "navigation")
      setFrameError(event.message);
  });
  const error = frameError ?? query.error?.message;
  if (error || !workspaceRoot) {
    return (
      <View style={styles.status}>
        <Text selectable style={styles.label}>
          {title ?? path} — {error ?? t("panels.file.directoryMissing")}
        </Text>
        {workspaceRoot && (
          <Button size="sm" variant="ghost" loading={query.isFetching} onPress={retry}>
            {t("common.actions.retry")}
          </Button>
        )}
      </View>
    );
  }
  if (html === undefined) {
    return (
      <View style={styles.status}>
        <LoadingSpinner color={muted} accessibilityLabel={t("panels.file.loading")} />
      </View>
    );
  }
  return (
    <View style={wide ? styles.wide : styles.figure} aria-label={title}>
      <HtmlFrame testID="assistant-visualization" html={html} onError={handleFrameError} />
    </View>
  );
}

const ThemedFigure = withUnistyles(Figure);
export default function Visualization(props: FigureProps) {
  return <ThemedFigure {...props} uniProps={visualizationTheme} />;
}

const styles = StyleSheet.create((theme) => ({
  figure: { width: "100%", maxWidth: 736 },
  wide: { width: "100%", maxWidth: 1024 },
  status: { minHeight: 80, flexDirection: "row", alignItems: "center", gap: theme.spacing[2] },
  label: { flexShrink: 1, color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
}));
