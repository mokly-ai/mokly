import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { runInNewContext } from "node:vm";

import {
  type Workflow,
  type WorkflowJob,
  runWorkflowShell,
} from "./workflow.js";

/** The credentialed configuration check that runs before the Pages deploy. */
export function pagesValidationScript(job: WorkflowJob): string {
  const step = job.steps.find(
    ({ id, env, run }) => id !== "deploy" && env?.CLOUDFLARE_API_TOKEN && run,
  );
  assert.ok(step?.run, "Missing Pages configuration check");
  return step.run;
}

/** Run the Pages deploy step and read the arguments that reach Wrangler. */
export async function pagesDeploy(
  workflow: Workflow,
  job: WorkflowJob,
  context: Readonly<Record<string, unknown>> = {},
) {
  const step = job.steps.find(({ id }) => id === "deploy");
  assert.ok(step?.run, "Missing deploy script");
  const stepEnv = Object.fromEntries(
    Object.entries(step.env ?? {}).map(([name, binding]) => {
      const expression = /^\$\{\{\s*(.*?)\s*\}\}$/u.exec(binding);
      const value: unknown = expression
        ? runInNewContext(
            expression[1]!.replace(/\.([\w]+(?:-[\w]+)+)/gu, '["$1"]'),
            {
              vars: { CLOUDFLARE_ACCOUNT_ID: "test-account" },
              secrets: { CLOUDFLARE_PAGES_API_TOKEN: "test-token" },
              ...context,
            },
          )
        : binding;
      assert.ok(typeof value === "string", `Missing deploy input: ${name}`);
      return [name, value];
    }),
  );
  const result = await runWorkflowShell(
    `export PATH="$PWD"\n${step.run}`,
    { ...workflow.env, ...job.env, ...stepEnv },
    async (root) => {
      await writeFile(
        path.join(root, "npx"),
        '#!/bin/bash\nprintf "%s\\0" "$@" >> arguments\n',
        { mode: 0o700 },
      );
    },
  );
  try {
    assert.equal(result.code, 0, result.output);
    const args = (await result.rootFiles("arguments")).split("\0").slice(0, -1);
    assert.equal(args.shift(), "--no-install", "use the installed Wrangler");
    if (args[0] === "--") args.shift();
    const { positionals, values } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        "project-name": { type: "string" },
        branch: { type: "string" },
        "commit-hash": { type: "string" },
      },
    });
    return { command: positionals, ...values };
  } finally {
    await result.dispose();
  }
}
