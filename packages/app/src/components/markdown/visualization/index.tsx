import { useMemo } from "react";
import { MarkdownBlockStack } from "../block-stack";
import { MarkdownRenderer, type MarkdownRendererProps } from "../renderer";
import Visualization from "./figure";
import { splitVisualizationReferences } from "./references";

export function AssistantMarkdown({
  codexThreadId,
  ...props
}: MarkdownRendererProps & { codexThreadId?: string }) {
  const parts = useMemo(
    () => splitVisualizationReferences(props.text, props.streaming),
    [props.text, props.streaming],
  );
  if (!parts) return <MarkdownRenderer {...props} />;
  return (
    <MarkdownBlockStack>
      {parts.map((part) => {
        if (part.kind === "markdown") {
          return (
            <MarkdownRenderer
              key={part.start}
              {...props}
              text={part.text}
              streaming={props.streaming && part === parts.at(-1)}
            />
          );
        }
        return (
          <Visualization
            key={part.start + ":" + part.path}
            {...part}
            client={props.client}
            workspaceRoot={props.workspaceRoot}
            serverId={props.serverId}
            codexThreadId={codexThreadId}
          />
        );
      })}
    </MarkdownBlockStack>
  );
}
