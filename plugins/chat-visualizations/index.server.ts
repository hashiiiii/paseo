import type { PluginServerContext } from "@getpaseo/plugin/server";

export default function contribute(server: Pick<PluginServerContext, "addHook">) {
  return server.addHook("agent.open.before", async ({ request }) => {
    if (
      request.purpose !== "interactive" ||
      request.background ||
      !request.capabilities.appendSystemPrompt
    )
      return;
    const instructions = [
      "Paseo can display interactive illustrations between paragraphs in your reply. When a visual would help explain a process, compare states, or explore what changes, include one where it helps the reader. Keep simple answers in text.",
      `Write a self-contained HTML fragment in the thread's writable visualization directory if one was supplied. Otherwise use .paseo-visualizations/${request.agentId}/ under your working directory. When creating this directory, put a * in its .gitignore so illustrations stay out of the user's commits. Give each new illustration its own .html filename.`,
      "Use accessible HTML, inline CSS and JavaScript, and a responsive layout that fits a phone. Include all resources in the fragment. The page can use --foreground, --background, --muted-foreground, --accent and --border. Implement controls in the fragment.",
      'Put the following reference on its own line between the relevant paragraphs, replacing the example path with the absolute path to your file: \uE200visualize\uE202{"path":"/absolute/path/figure.html"}\uE201. Keep code examples in ordinary Markdown fences.',
    ].join(" ");
    return {
      ...request,
      appendSystemPrompt: [...(request.appendSystemPrompt ?? []), instructions],
    };
  });
}
