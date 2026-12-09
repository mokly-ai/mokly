import { chromium, expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { ownExampleServerUrl } from "./example_servers.js";
import { McpProcess, pngSize, type ToolResult } from "./mokly_mcp_process.js";

const WELCOME = "example/screens/welcome";
const ACTION = "example/components/action";
const TOUR = "example/tour";

/**
 * Run the steps with a `mokly mcp` process that reads the example serve of
 * this worker and makes its pictures with Playwright's Chromium. The process
 * must exit 0 when its input ends, and write only answers.
 */
async function withServer(
  steps: (server: McpProcess) => Promise<void>,
): Promise<void> {
  const origin = ownExampleServerUrl();
  if (!origin)
    throw new Error("The browser suite gives this worker no example serve");
  const server = new McpProcess(origin, chromium.executablePath());
  try {
    await steps(server);
    expect(await server.close(), server.stderr).toBe(0);
    expect(server.noise).toEqual([]);
  } finally {
    server.kill();
  }
}

/** The one text of a tool result. */
function text(result: ToolResult): string {
  const texts = result.content.flatMap((part) =>
    part.type === "text" ? [part.text] : [],
  );
  expect(texts).toHaveLength(1);
  return texts[0] ?? "";
}

/** The size of the PNG of a picture result, after its checks. */
function pictureSize(result: ToolResult): { width: number; height: number } {
  expect(result.isError, text(result)).toBe(false);
  const [image] = result.content;
  if (image?.type !== "image")
    throw new Error("The result starts with no image");
  expect(image.mimeType).toBe("image/png");
  return pngSize(image.data);
}

/** The entries of a `list_entries` result. */
function entries(result: ToolResult): { path: string }[] {
  expect(result.isError).toBe(false);
  const listed: unknown = JSON.parse(text(result));
  if (typeof listed !== "object" || listed === null || !("entries" in listed))
    throw new Error("The entry list has no entries");
  const found: unknown = listed.entries;
  if (!Array.isArray(found)) throw new Error("The entries are not a list");
  return found.map((entry: unknown) => {
    if (typeof entry !== "object" || entry === null || !("path" in entry))
      throw new Error("An entry has no path");
    return { ...entry, path: String(entry.path) };
  });
}

test("mokly mcp initializes and lists both read-only tools", async () => {
  await withServer(async (server) => {
    expect(await server.initialize()).toMatchObject({
      protocolVersion: "2025-11-25",
      capabilities: { tools: {} },
      serverInfo: { name: "mokly" },
    });
    expect(await server.request("tools/list", {})).toMatchObject({
      result: {
        tools: [
          { name: "list_entries", annotations: { readOnlyHint: true } },
          { name: "render_entry", annotations: { readOnlyHint: true } },
        ],
      },
    });
  });
});

test("list_entries lists the example entries, and a query narrows them", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const listed = entries(await server.call("list_entries", {}));
    expect(listed).toContainEqual(
      expect.objectContaining({
        path: WELCOME,
        kind: "screen",
        viewports: ["mobile", "desktop"],
      }),
    );
    expect(listed).toContainEqual(
      expect.objectContaining({ path: ACTION, kind: "component" }),
    );
    expect(listed).toContainEqual(
      expect.objectContaining({
        path: TOUR,
        kind: "use-case",
        steps: [WELCOME, "example/screens/details"],
      }),
    );
    const narrowed = entries(
      await server.call("list_entries", { query: "SCREENS/WELCOME" }),
    );
    expect(narrowed.map((entry) => entry.path)).toEqual([
      WELCOME,
      `${WELCOME}/empty`,
    ]);
  });
});

test("render_entry pictures a screen in the frame of each viewport", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const [desktop, mobile] = await Promise.all([
      server.call("render_entry", { path: WELCOME, viewport: "desktop" }),
      server.call("render_entry", { path: WELCOME, viewport: "mobile" }),
    ]);
    expect(pictureSize(desktop)).toEqual({ width: 1280, height: 800 });
    expect(text(desktop)).toMatch(
      /^example\/screens\/welcome · Desktop · Light · 1280 × 800 · revision \d+$/,
    );
    expect(pictureSize(mobile)).toEqual({ width: 390, height: 844 });
  });
});

test("render_entry pictures a component at its content box", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const { width, height } = pictureSize(
      await server.call("render_entry", { path: ACTION }),
    );
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(width * height).toBeLessThan(1280 * 800);
    expect(width).toBeLessThanOrEqual(1280);
    expect(height).toBeLessThanOrEqual(800);
  });
});

test("render_entry gives a tool error for a path with no entry", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const missing = await server.call("render_entry", {
      path: "example/no-such-entry",
    });
    expect(missing.isError).toBe(true);
    expect(text(missing)).toContain("example/no-such-entry");
  });
});
