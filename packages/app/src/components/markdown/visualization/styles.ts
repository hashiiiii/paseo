import type { Theme } from "@/styles/theme";
import { viewerControls, viewerCss } from "./vendor/codex-viewer";

export function visualizationTheme({ colorScheme, colors }: Theme) {
  return {
    muted: colors.foregroundMuted,
    themeCss: `:root {
      color-scheme: ${colorScheme};
      --color-background-primary: ${colors.surface0}; --color-background-secondary: ${colors.surface2};
      --color-text-primary: ${colors.foreground}; --color-text-secondary: ${colors.foregroundMuted};
      --color-text-info: ${colors.accent}; --color-text-inverse: ${colors.accentForeground};
      --color-border-primary: ${colors.border}; --color-border-secondary: ${colors.border};
      --color-ring-primary: ${colors.ring};
    }`,
  };
}

export function visualizationDocument(fragment: string, themeCss: string): string {
  // The public Codex viewer opens a new browser page. Paseo already supplies the sandbox and sizes it to its content.
  return `<style>/*! OpenAI Codex, Copyright 2025 OpenAI. Apache-2.0. */
${viewerCss}
${themeCss}
html > body { padding: 0 }
.viz-carousel-previous i:empty::before { content: "‹" }
.viz-carousel-next i:empty::before { content: "›" }
</style>${fragment}${viewerControls}`;
}
