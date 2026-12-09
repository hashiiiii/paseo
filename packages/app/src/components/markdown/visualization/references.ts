import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";
import { markdownReferenceDefinitions } from "../definitions";
import { isAbsolutePath } from "@/utils/path";

const marker = "\uE200visualize\uE202";
const endMarker = "\uE201";
const directive = /^:{1,2}codex-inline-vis\{((?:\s*(?:path|file|title|mode)="[^"\r\n]*"\s*)+)\}$/;
const attributesSchema = z.object({
  path: z.string().optional(),
  file: z.string().optional(),
  title: z.string().optional(),
  mode: z.literal("wide").optional(),
  type: z.literal("inline").optional(),
});

interface VisualizationReference {
  kind: "visualization";
  path: string;
  title?: string;
  wide?: true;
}

type Segment = ({ kind: "markdown"; text: string } | VisualizationReference) & { start: number };

// Codex stores a thread's figures under the UTC date encoded in its UUIDv7.
export function visualizationReadTarget(
  path: string,
  workspaceRoot: string,
  codexThreadId?: string,
) {
  const uuid = codexThreadId?.match(
    /^([\da-f]{8})-([\da-f]{4})-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i,
  );
  if (uuid) {
    const createdAt = new Date(Number.parseInt(uuid[1] + uuid[2], 16));
    const date = createdAt.toISOString().slice(0, 10).replace(/-/g, "/");
    const directory = `.codex/visualizations/${date}/${codexThreadId}`;
    const normalized = path.replace(/\\/g, "/");
    const name = normalized.slice(normalized.lastIndexOf("/") + 1);
    if (normalized === name || normalized.endsWith(`/${directory}/${name}`)) {
      return { root: `~/${directory}`, path: name };
    }
  }
  return { root: workspaceRoot, path };
}

function parseReference(line: string): VisualizationReference | null {
  let value: unknown;
  if (line.startsWith(marker) && line.endsWith(endMarker)) {
    const body = line.slice(marker.length, -1);
    try {
      value = body.startsWith("{") ? JSON.parse(body) : { file: body };
    } catch {
      return null;
    }
  } else {
    const attributes = directive.exec(line)?.[1];
    if (!attributes) return null;
    value = Object.fromEntries(
      Array.from(attributes.matchAll(/(\w+)="([^"]*)"/g), ([, name, content]) => [name, content]),
    );
  }
  const parsed = attributesSchema.safeParse(value);
  if (!parsed.success) return null;
  const { title, mode } = parsed.data;
  const path = parsed.data.path ?? parsed.data.file;
  if (!path || !/\.html$/i.test(path) || Array.from(path).some((char) => char.charCodeAt(0) < 32))
    return null;
  if (path.split(/[\\/]/).includes("..")) return null;
  if (!isAbsolutePath(path) && (/[\\/:]/.test(path) || path.toLowerCase() === ".html")) return null;
  return {
    kind: "visualization",
    path,
    ...(title ? { title } : {}),
    ...(mode === "wide" ? { wide: true } : {}),
  };
}

function isPartialReference(line: string): boolean {
  return (
    marker.startsWith(line) ||
    (line.startsWith(marker) && !line.includes(endMarker)) ||
    (/^:{1,2}codex-inline-vis\{/.test(line) && !line.endsWith("}"))
  );
}

/** A reference occupies its own line in reply prose. The same line in a code example is literal. */
export function splitVisualizationReferences(
  markdown: string,
  streaming = false,
): Segment[] | null {
  if (!markdown.includes("\uE200") && !markdown.includes(":codex-inline-vis")) return null;
  const tree = fromMarkdown(markdown);
  const parts: Segment[] = [];
  let cursor = 0;
  function pushMarkdown(end: number) {
    const text = markdown.slice(cursor, end);
    if (text.trim()) parts.push({ kind: "markdown", start: cursor, text });
  }
  for (const block of tree.children) {
    if (block.type !== "paragraph" || !block.position) continue;
    const start = block.position.start.offset!;
    const source = markdown.slice(start, block.position.end.offset);
    for (const match of source.matchAll(
      /^(?: {0,3})(\uE200[^\r\n]*|:{1,2}codex-inline-vis\{[^\r\n]*)$/gm,
    )) {
      const line = match[1].trimEnd();
      const offset = start + match.index!;
      // Multiline code spans also belong to a paragraph. Only its direct prose can embed a file.
      const first = offset + match[0].indexOf(match[1]);
      if (
        !block.children.some(
          (node) =>
            node.type === "text" &&
            node.position!.start.offset! <= first &&
            first < node.position!.end.offset!,
        )
      )
        continue;
      const next = offset + match[0].length;
      const reference = parseReference(line);
      const pending = streaming && next === markdown.length && isPartialReference(line);
      if (!reference && !pending) continue;
      pushMarkdown(offset);
      if (reference) parts.push({ ...reference, start: offset });
      cursor = next;
    }
  }
  if (cursor === 0) return null;
  pushMarkdown(markdown.length);
  // A link can be defined on the far side of a figure. Keep its destination in both fragments.
  const definitions = markdownReferenceDefinitions(tree);
  if (definitions) {
    const prefix = definitions + "\n\n";
    for (const part of parts) if (part.kind === "markdown") part.text = prefix + part.text;
  }
  return parts;
}
