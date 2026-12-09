import type { Definition, Nodes } from "mdast";

/** A figure splits the document, but references on either side share the first definition. */
export function markdownReferenceDefinitions(tree: Nodes): string {
  const definitions = new Map<string, Definition>();
  function visit(node: Nodes) {
    if (node.type === "definition" && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node);
    } else if ("children" in node) node.children.forEach(visit);
  }
  visit(tree);
  return [...definitions.values()]
    .map((node) => {
      const label = node.identifier.replace(/[\\[\]]/g, "\\$&");
      const url = node.url.replace(/[\\<>]/g, "\\$&");
      const title = node.title ? ` "${node.title.replace(/[\\"]/g, "\\$&")}"` : "";
      return `[${label}]: <${url}>${title}`;
    })
    .join("\n");
}
