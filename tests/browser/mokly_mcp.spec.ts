import { chromium, expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { ownExampleServerUrl } from "./example_servers.js";
import {
  BEACON,
  SCRIPTED_SCREEN,
  ScriptedFramesServe,
} from "./mokly_mcp_frames.js";
import { McpProcess } from "./mokly_mcp_process.js";
import {
  entries,
  lineEnd,
  pictureSize,
  SERVE_ONLY,
  text,
} from "./mokly_mcp_results.js";
import {
  NO_SANDBOX_LINE,
  UnsandboxedBrowser,
} from "./mokly_mcp_unsandboxed.js";
import { canvasFrame } from "./workspace_actions.js";

const WELCOME = "example/screens/welcome";
const ACTION = "example/components/action";
const MEMBER = "example/components/workspace-member";
const TOUR = "example/tour";

/**
 * Run the steps with a `mokly mcp` process that reads the serve at `origin`,
 * by default the example serve of this worker, and makes its pictures with
 * `browser`, by default Playwright's Chromium. The process must exit 0 when
 * its input ends, and write only answers. Give its error output.
 */
async function withServer(
  steps: (server: McpProcess) => Promise<void>,
  origin = ownExampleServerUrl(),
  browser = chromium.executablePath(),
): Promise<string> {
  if (!origin)
    throw new Error("The browser suite gives this worker no example serve");
  const server = new McpProcess(origin, browser);
  try {
    await steps(server);
    expect(await server.close(), server.stderr).toBe(0);
    expect(server.noise).toEqual([]);
    return server.stderr;
  } finally {
    server.kill();
  }
}

test("mokly mcp initializes and lists its read-only tools", async () => {
  await withServer(async (server) => {
    expect(await server.initialize()).toMatchObject({
      protocolVersion: "2025-11-25",
      capabilities: { tools: {} },
      serverInfo: { name: "mokly" },
      instructions: expect.stringContaining("call build_errors"),
    });
    expect(await server.request("tools/list", {})).toMatchObject({
      result: {
        tools: [
          { name: "list_entries", annotations: { readOnlyHint: true } },
          { name: "render_entry", annotations: { readOnlyHint: true } },
          { name: "build_errors", annotations: { readOnlyHint: true } },
        ],
      },
    });
  });
});

test("build_errors reports a settled example serve without failures", async () => {
  await withServer(async (server) => {
    await server.initialize();
    const result = await server.call("build_errors", {});
    const json = text(result);
    expect(result.isError, json).toBe(false);
    const state: unknown = JSON.parse(json);
    expect(state).toMatchObject({
      settled: true,
      failedViews: [],
      pendingViews: [],
    });
    expect(state).not.toHaveProperty("failedRebuild");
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
  let line = "";
  const stderr = await withServer(async (server) => {
    await server.initialize();
    const [desktop, mobile] = await Promise.all([
      server.call("render_entry", { path: WELCOME, viewport: "desktop" }),
      server.call("render_entry", { path: WELCOME, viewport: "mobile" }),
    ]);
    expect(pictureSize(desktop)).toEqual({ width: 1280, height: 800 });
    line = text(desktop);
    expect(pictureSize(mobile)).toEqual({ width: 390, height: 844 });
  });
  expect(line).toMatch(
    new RegExp(
      `^${WELCOME} · Desktop · Light · 1280 × 800 · revision \\d+${lineEnd(stderr)}$`,
      "u",
    ),
  );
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
  let line = "";
  const stderr = await withServer(async (server) => {
    await server.initialize();
    const picture = await server.call("render_entry", {
      path: MEMBER,
      colorScheme: "light",
    });
    expect(pictureSize(picture)).toEqual(size);
    line = text(picture);
  });
  expect(line).toMatch(
    new RegExp(
      `^${MEMBER} · Desktop · Light · ${size.width} × ${size.height} · revision \\d+${lineEnd(stderr)}$`,
      "u",
    ),
  );
});

test("render_entry runs no script of the document or of its frames", async () => {
  const frames = await ScriptedFramesServe.start();
  try {
    let line = "";
    await withServer(async (server) => {
      await server.initialize();
      const picture = await server.call("render_entry", {
        path: SCRIPTED_SCREEN,
        viewport: "desktop",
      });
      pictureSize(picture);
      line = text(picture);
    }, frames.origin);
    // Where Chromium's sandbox cannot start, such as on a CI runner without
    // user namespaces, the browser loads only serve, and the line of its
    // picture says so. So the frame from another site loads only in the
    // sandbox. In both, no script asks for its path.
    expect(
      frames.requests.includes("/frame.html"),
      frames.requests.join(" "),
    ).toBe(!line.endsWith(SERVE_ONLY));
    expect(frames.requests.filter((path) => path.startsWith(BEACON))).toEqual(
      [],
    );
  } finally {
    await frames.close();
  }
});

test("render_entry without Chromium's sandbox loads only serve and says so", async () => {
  const frames = await ScriptedFramesServe.start();
  const browser = await UnsandboxedBrowser.write(chromium.executablePath());
  try {
    const stderr = await withServer(
      async (server) => {
        await server.initialize();
        const picture = await server.call("render_entry", {
          path: SCRIPTED_SCREEN,
          viewport: "desktop",
        });
        expect(pictureSize(picture)).toEqual({ width: 1280, height: 800 });
        expect(text(picture)).toBe(
          `${SCRIPTED_SCREEN} · Desktop · Light · 1280 × 800 · revision 1${SERVE_ONLY}`,
        );
      },
      frames.origin,
      browser.program,
    );
    expect(frames.requests).not.toContain("/frame.html");
    expect(frames.requests.filter((path) => path.startsWith(BEACON))).toEqual(
      [],
    );
    // As root, the server starts each browser without the sandbox at once,
    // so the cause of its warning is root, not the line of the wrapper.
    const cause =
      process.geteuid?.() === 0 ? "the server runs as root" : NO_SANDBOX_LINE;
    expect(stderr).toBe(
      `! The picture browser runs without Chromium's sandbox: ${cause}.\n`,
    );
  } finally {
    await browser.remove();
    await frames.close();
  }
});

test("render_entry never pictures the 404 answer that serve gives its browser", async () => {
  // The document answers the tool's own read, and then 404 to the browser,
  // while the index stays the same.
  const frames = await ScriptedFramesServe.start({ goneAfterFirst: true });
  try {
    await withServer(async (server) => {
      await server.initialize();
      const result = await server.call("render_entry", {
        path: SCRIPTED_SCREEN,
        viewport: "desktop",
      });
      expect(result).toEqual({
        content: [
          {
            type: "text",
            text: `Serve has no document for ${SCRIPTED_SCREEN} now. The catalogue changed while the picture was made. Try again.`,
          },
        ],
        isError: true,
      });
    }, frames.origin);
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
