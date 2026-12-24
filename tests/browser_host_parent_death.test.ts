import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";

import {
  processTree,
  running,
  type TreeProcess,
} from "../scripts/verification/process-tree.mjs";

import { serveHost } from "./browser/hosts.js";
import { consumer, shim } from "./helpers/mokly_serve.js";

test(
  "killing the Serve binary leaves no sidecar of its browser host",
  {
    skip:
      process.platform === "win32"
        ? "browser hosts require POSIX groups"
        : false,
    timeout: 120_000,
  },
  async (context) => {
    const root = await consumer(context, {
      "specs/entries.mockup.ts": `import React from 'react'; import {defineScreen} from '@mokly/mokly';
export const home=defineScreen({path:'home',title:'Home',description:'',render:()=>React.createElement('main',null,'Home')});`,
    });
    const host = await serveHost(
      [shim, "serve", "--no-watch", "--port", "0", "--sidecars", "1"],
      root,
    );
    let killed = false;
    let sidecars: TreeProcess[] = [];
    try {
      const response = await fetch(
        `${host.url}/static/mokly-generated/home/index.mobile.html`,
      );
      assert.equal(response.status, 200);
      assert.match(await response.text(), /Home/);
      const binaryPid = host.binaryPid;
      sidecars = processTree(binaryPid).filter(({ command }) =>
        /[/\\]sidecar\.js(?: |$)/u.test(command),
      );
      assert.ok(sidecars.length > 0, "the host must own a real sidecar");
      process.kill(binaryPid, "SIGKILL");
      killed = true;
      // Observe parent-death protection before invoking the host's tree drain.
      // This deadline is a hang guard; only the process state decides success.
      const signal = AbortSignal.timeout(10_000);
      while (running(sidecars).length > 0) {
        signal.throwIfAborted();
        await setImmediate();
      }
      assert.deepEqual(running(sidecars), []);
      // The chain exits by itself; an interrupt during its exit would end it by signal.
      await host.exited(AbortSignal.timeout(10_000));
    } finally {
      try {
        if (killed)
          await assert.rejects(host.close(), {
            message:
              /^Example Serve did not stop cleanly, exit code 1, signal null:\n/,
          });
        else await host.close();
      } finally {
        killSurvivingSidecars(sidecars);
      }
    }
  },
);

function killSurvivingSidecars(sidecars: TreeProcess[]): void {
  for (const { pgid } of running(sidecars)) {
    try {
      process.kill(-pgid, "SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  }
}
