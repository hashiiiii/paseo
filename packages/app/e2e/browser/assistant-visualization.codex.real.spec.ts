import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { submitMessage } from "../support/helpers/composer";
import { cleanupRewindFlow, launchAgent, type AgentHandle } from "../support/helpers/rewind-flow";

test("a Codex reply embeds an interactive host file and can retry a missing figure", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const cwd = await realpath(await mkdtemp(path.join(tmpdir(), "paseo-visualization-")));
  let handle: AgentHandle | undefined;
  try {
    handle = await launchAgent({
      page,
      provider: "codex",
      cwd,
      mode: "full-access",
      providerConfig: { model: undefined },
    });
    const file = path.join(cwd, "flow.html");
    const fragment = [
      '<div class="nav nav-pills" role="tablist" aria-label="PTY flow">',
      '<button class="nav-link" role="tab" id="input" aria-controls="in" aria-selected="true">Input</button>',
      '<button class="nav-link" role="tab" id="output" aria-controls="out">Output</button></div>',
      '<p role="tabpanel" id="in">Terminal to shell</p>',
      '<p role="tabpanel" id="out" hidden>Shell to terminal</p>',
    ].join("");
    await writeFile(file, fragment);
    const reference = `\uE200visualize\uE202${JSON.stringify({ path: file })}\uE201`;
    // A fixed reply lets the test compare the exact same figure before and after reconnecting.
    await submitMessage(
      page,
      [
        "Reply with exactly the following three paragraphs in order. The HTML already exists.",
        "Before the figure.",
        reference,
        "After the figure.",
      ].join("\n\n"),
    );
    const finish = await handle.client.waitForFinish(handle.agentId, 180_000);
    expect(finish.status, finish.final?.lastError ?? undefined).toBe("idle");
    expect(finish.final?.lastError).toBeFalsy();
    const reply = page.getByTestId("assistant-message").filter({ hasText: "Before the figure." });
    await expect(reply).toContainText("After the figure.");
    const frame = reply.getByTestId("assistant-visualization").contentFrame();
    await expect(frame.getByRole("tabpanel")).toHaveText("Terminal to shell");
    await frame.getByRole("tab", { name: "Output" }).click();
    await expect(frame.getByRole("tabpanel")).toHaveText("Shell to terminal");
    await expect(reply).not.toContainText("flow.html");

    await rm(file);
    await page.reload();
    const retry = reply.getByRole("button", { name: "Retry" });
    await expect(retry).toBeVisible();
    await expect(reply).toContainText("flow.html");
    await writeFile(file, fragment);
    await retry.click();
    await expect(frame.getByRole("tabpanel")).toHaveText("Terminal to shell");
  } finally {
    await cleanupRewindFlow({ handle, cwd });
  }
});
