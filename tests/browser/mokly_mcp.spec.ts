import { chromium, expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { ownExampleServerUrl } from "./example_servers.js";
import {
  BEACON,
  SCRIPTED_SCREEN,
  ScriptedFramesServe,
} from "./mokly_mcp_frames.js";
import { McpProcess, pngSize, type ToolResult } from "./mokly_mcp_process.js";
import { canvasFrame } from "./workspace_actions.js";

const WELCOME = "example/screens/welcome";
const ACTION = "example/components/action";
const MEMBER = "example/components/workspace-member";
const TOUR = "example/tour";

/**
 * Run the steps with a `mokly mcp` process that reads the serve at `origin`,
 * by default the example serve of this worker, and makes its pictures with
 * Playwright's Chromium. The process must exit 0 when its input ends, and
 * write only answers.
 */
async function withServer(
  steps: (server: McpProcess) => Promise<void>,
  origin = ownExampleServerUrl(),
): Promise<void> {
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
    // The whole catalogue passes the bound of one answer, so the agent gives
    // a folder of the paths as the query.
    const listed = entries(
      await server.call("list_entries", { query: "example/" }),
    );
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

test("render_entry pictures a component at the size of its frame in the viewer", async ({
  page,
}) => {
  // The member's root has a margin of 24 pixels, which its frame keeps on
  // each side.
  await page.goto(`/view/${MEMBER}/`);
  const own = page.locator(
    `${canvasFrame("desktop", "light")}[data-workspace-variant="${MEMBER}"]`,
  );
  await expect(own).toHaveAttribute("data-mokly-frame-state", "ready");
  const frame = page.locator(".mbk-canvas-frame").filter({ has: own });
  const nominal = () =>
    frame.evaluate(({ style }) => {
      return {
        height: Number(style.getPropertyValue("--mbk-canvas-frame-height")),
        width: Number(style.getPropertyValue("--mbk-canvas-frame-width")),
      };
    });
  // The frame keeps the desktop size until the viewer measures its content.
  await expect
    .poll(async () => {
      const { width, height } = await nominal();
      return width !== 1280 || height !== 800;
    })
    .toBe(true);
  const { width, height } = await nominal();
  const size = { width: Math.ceil(width), height: Math.ceil(height) };
  await withServer(async (server) => {
    await server.initialize();
    const picture = await server.call("render_entry", {
      path: MEMBER,
      colorScheme: "light",
    });
    expect(pictureSize(picture)).toEqual(size);
    expect(text(picture)).toMatch(
      new RegExp(
        `^${MEMBER} · Desktop · Light · ${size.width} × ${size.height} · revision \\d+$`,
        "u",
      ),
    );
  });
});

test("render_entry runs no script of the document or of its frames", async () => {
  const frames = await ScriptedFramesServe.start();
  try {
    await withServer(async (server) => {
      await server.initialize();
      pictureSize(
        await server.call("render_entry", {
          path: SCRIPTED_SCREEN,
          viewport: "desktop",
        }),
      );
    }, frames.origin);
    // The frame from another site loaded, and no script asked for its path.
    expect(frames.requests).toContain("/frame.html");
    expect(frames.requests.filter((path) => path.startsWith(BEACON))).toEqual(
      [],
    );
  } finally {
    await frames.close();
  }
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
