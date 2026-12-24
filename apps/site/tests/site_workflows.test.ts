import assert from "node:assert/strict";
import test from "node:test";

import { pagesDeploy, pagesValidationScript } from "./helpers/pages_deploy.js";
import {
  actionStep,
  allowsPullRequest,
  readWorkflow,
  runWorkflowShell,
} from "./helpers/workflow.js";

const site = await readWorkflow("site.yml");
const previews = await readWorkflow("pr-previews.yml");
const ci = await readWorkflow("ci.yml");
const desktop = await readWorkflow("desktop-release.yml");
const build = site.jobs["build-pr"]!;
const record = site.jobs["close-pr"]!;
const deploy = previews.jobs["deploy-site"]!;
const close = previews.jobs["close-site"]!;
const report = previews.jobs.report!;

test("close cleanup checks out the default ref after the PR head is deleted", () => {
  const checkout = actionStep(close, "actions/checkout");
  assert.equal(checkout.with?.ref, undefined);
  assert.equal(checkout.with?.["persist-credentials"], false);
  assert.equal(
    actionStep(build, "actions/checkout").with?.ref,
    "${{ github.event.pull_request.head.sha }}",
  );
  // The credentialed deploy runs only the default branch, never the PR head.
  const trusted = actionStep(deploy, "actions/checkout");
  assert.equal(trusted.with?.ref, undefined);
  assert.equal(trusted.with?.["persist-credentials"], false);
});

test("site and CI actions use immutable reviewed pins and isolate secrets", () => {
  const approved = new Set([
    "actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10",
    "actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38",
    "actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093",
    "actions/download-artifact@3e5f45b2cfb9172054b4087a40e8e0b5a5461e7c",
    "actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02",
    "Swatinem/rust-cache@d1527c8f67ef9af357290475d4af4b0fab8f12e0",
    "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6",
    "actions/github-script@ed597411d8f924073f98dfc5c65a23a2325f34cd",
    "actions/setup-node@820762786026740c76f36085b0efc47a31fe5020",
    "actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830",
    "actions/cache/restore@0057852bfaa89a56745cba8c7296529d2fc39830",
    "actions/cache/save@0057852bfaa89a56745cba8c7296529d2fc39830",
    "actions/upload-artifact@043fb46d1a93c77aae656e7c1c64a875d1fc6a0a",
    "dtolnay/rust-toolchain@6bed0761d98439e5a578e2877258200ad565ba87",
    "Swatinem/rust-cache@6323deb102c322ba6fcbdcafc7e3dddab59af2b6",
    "google-github-actions/auth@7c6bc770dae815cd3e89ee6cdf493a5fab2cc093",
    "google-github-actions/setup-gcloud@aa5489c8933f4cc7a4f7d45035b3b1440c9c10db",
    "taiki-e/install-action@fe3acb53a98b62c772db35de75ce0e4595e7ca8c",
  ]);
  for (const workflow of [site, previews, ci, desktop]) {
    for (const job of Object.values(workflow.jobs)) {
      for (const step of job.steps) {
        if (!step.uses) continue;
        assert.match(step.uses, /@[a-f0-9]{40}$/);
        assert.ok(approved.has(step.uses), step.uses);
      }
    }
  }
  assertSecretsOnlyInEnv(site);
  assertSecretsOnlyInEnv(previews);
  assertSecretsOnlyInEnv(desktop);
  // The pull request jobs run the code of the pull request with no secret.
  assert.doesNotMatch(JSON.stringify(site), /\bsecrets\./);
  assert.doesNotMatch(JSON.stringify(previews.jobs.check), /\bsecrets\./);
  const credentialSteps = [deploy, close].flatMap((job) =>
    job.steps.filter((step) => step.env?.CLOUDFLARE_API_TOKEN),
  );
  assert.equal(credentialSteps.length, 3);
  for (const step of credentialSteps) {
    assert.equal(
      step.env?.CLOUDFLARE_ACCOUNT_ID,
      "${{ vars.CLOUDFLARE_ACCOUNT_ID }}",
    );
    assert.equal(
      step.env?.CLOUDFLARE_API_TOKEN,
      "${{ secrets.CLOUDFLARE_PAGES_API_TOKEN || secrets.CLOUDFLARE_API_TOKEN }}",
    );
  }
});

test("site events and guards exclude forks and release pull requests", () => {
  assert.deepEqual(site.on, {
    pull_request: { types: ["opened", "synchronize", "reopened", "closed"] },
  });
  assert.deepEqual(site.permissions, {
    contents: "read",
  });
  assert.deepEqual(site.concurrency, {
    group: "site-${{ github.event.pull_request.number || github.ref }}",
    "cancel-in-progress": true,
  });
  for (const [job, event, action, decision] of [
    [build, "pull_request", "opened", "deploy"],
    [record, "pull_request", "closed", "close"],
    [deploy, "workflow_run", "completed", "deploy"],
    [close, "workflow_run", "completed", "close"],
  ] as const) {
    const options = { action, event, record: decision } as const;
    assert.equal(allowsPullRequest(job, options), true);
    assert.equal(allowsPullRequest(job, { ...options, fork: true }), false);
    assert.equal(
      allowsPullRequest(job, {
        ...options,
        branch: "release-please--branches--main",
      }),
      false,
    );
    // A trusted job has no labels in its event. It changes only what a pull
    // request job recorded, and those jobs skip a labelled release pull
    // request.
    if (event !== "workflow_run")
      assert.equal(
        allowsPullRequest(job, {
          ...options,
          labels: ["autorelease: pending"],
        }),
        false,
      );
  }
  // The build skips a closed pull request, and the close record skips an open
  // one. The trusted jobs start only for the decision of the record check.
  assert.equal(allowsPullRequest(build, { action: "closed" }), false);
  assert.equal(allowsPullRequest(record, { action: "opened" }), false);
  for (const decision of ["close", "skip"] as const)
    assert.equal(
      allowsPullRequest(deploy, { event: "workflow_run", record: decision }),
      false,
    );
  for (const decision of ["deploy", "skip"] as const)
    assert.equal(
      allowsPullRequest(close, { event: "workflow_run", record: decision }),
      false,
    );
});

test("deployments derive origins and build the site without mockups", () => {
  for (const job of [deploy, close])
    assert.equal(job.env?.CLOUDFLARE_PROJECT_NAME, "mokly-site");
  const marker = "<!-- mokly-site -->";
  assert.equal(close.env?.MOKLY_COMMENT_MARKER, marker);
  assert.ok(
    report.steps.some(
      ({ uses, env }) =>
        uses?.startsWith("actions/github-script@") &&
        env?.MOKLY_COMMENT_MARKER === marker,
    ),
    "the report job writes the site comment",
  );
  assert.equal(
    build.env?.SITE_ORIGIN,
    "https://pr-${{ github.event.pull_request.number }}.mokly-site.pages.dev",
  );
  for (const job of [build, deploy]) {
    const node = actionStep(job, "actions/setup-node");
    assert.equal(node.with?.["node-version-file"], ".nvmrc");
    assert.equal(
      node.with?.["package-manager-cache"],
      false,
      "credentialed deploy jobs restore no npm cache",
    );
    assert.ok(
      job.steps.some(({ run }) =>
        run?.includes("npm install --global npm@11.21.0"),
      ),
      "install the pinned npm",
    );
  }
  const buildInstall = build.steps.findIndex(
    ({ run }) => run === "npm ci || npm ci",
  );
  const siteBuild = build.steps.findIndex(
    ({ run }) => run === "npm run site:build",
  );
  assert.ok(
    buildInstall >= 0 && siteBuild > buildInstall,
    "install before building",
  );
  const deployInstall = deploy.steps.findIndex(
    ({ run }) => run === "npm ci || npm ci",
  );
  const deployStep = deploy.steps.findIndex(({ id }) => id === "deploy");
  assert.ok(
    deployInstall >= 0 && deployStep > deployInstall,
    "install before deploying",
  );
});

test("each preview deploy sends its confirmed branch and pull request head to Pages", async () => {
  const head = "a".repeat(40);
  for (const [job, folder, project] of [
    [deploy, "dist", "mokly-site"],
    [
      previews.jobs["deploy-preview"]!,
      ".context/mokly-preview-deploy",
      "mokabook",
    ],
  ] as const)
    assert.deepEqual(
      await pagesDeploy(previews, job, {
        github: { sha: "b".repeat(40) },
        // The record check unpacks an upload, so its outputs choose no branch.
        needs: { check: { outputs: { branch: "main", "head-sha": head } } },
        steps: { open: { outputs: { current: "true", branch: "pr-71" } } },
      }),
      {
        command: ["wrangler", "pages", "deploy", folder],
        "project-name": project,
        branch: "pr-71",
        "commit-hash": head,
      },
    );
});

test("missing deployment settings fail before build with an annotation", async (t) => {
  const configured = {
    CLOUDFLARE_ACCOUNT_ID: "test-account",
    CLOUDFLARE_API_TOKEN: "test-token",
    CLOUDFLARE_PROJECT_NAME: "mokly-site",
    MKC_DOMAIN: "example.com",
    SITE_ORIGIN: "https://example.com",
  };
  const script = pagesValidationScript(deploy);
  for (const setting of Object.keys(configured)) {
    const result = await runWorkflowShell(script, {
      ...configured,
      [setting]: "",
    });
    t.after(result.dispose);
    assert.equal(result.code, 1, `deploy-site accepted empty ${setting}`);
    assert.match(result.output, /::error/);
    assert.ok(result.output.includes(setting));
    assert.ok(!result.output.includes("test-token"));
  }
  const result = await runWorkflowShell(script, configured);
  t.after(result.dispose);
  assert.equal(result.code, 0);
});

function assertSecretsOnlyInEnv(value: unknown, insideEnv = false): void {
  if (typeof value === "string") {
    if (!insideEnv) assert.doesNotMatch(value, /\$\{\{[^}]*\bsecrets\b/);
  } else if (Array.isArray(value)) {
    for (const item of value) assertSecretsOnlyInEnv(item, insideEnv);
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value))
      assertSecretsOnlyInEnv(item, insideEnv || key === "env");
  }
}
