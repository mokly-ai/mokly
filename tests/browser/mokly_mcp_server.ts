import { chromium, expect } from "@playwright/test";

import { ownExampleServerUrl } from "./example_servers.js";
import { McpProcess } from "./mokly_mcp_process.js";

/**
 * Run the steps with a `mokly mcp` process that reads the serve at `origin`,
 * by default the example serve of this worker, and makes its pictures with
 * `browser`, by default Playwright's Chromium. The process must exit 0 when
 * its input ends, and write only answers. Give its error output.
 */
export async function withServer(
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
