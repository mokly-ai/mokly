import assert from "node:assert/strict";
import test from "node:test";

import {
  allowsPullRequest,
  readWorkflow,
  runWorkflowShell,
  workflowStep,
} from "./helpers/workflow.js";

const site = await readWorkflow("site.yml");
const ci = await readWorkflow("ci.yml");
const desktop = await readWorkflow("desktop-release.yml");

test("the PR build checks out its head and deployment and cleanup check out main", () => {
  for (const [name, ref] of [
    ["build-pr", "${{ github.event.pull_request.head.sha }}"],
    ["deploy-pr", "main"],
    ["close-pr", "main"],
  ] as const) {
    const checkout = workflowStep(site.jobs[name]!, "Check out repository");
    assert.equal(checkout.with?.ref, ref, name);
    assert.equal(checkout.with?.["persist-credentials"], false, name);
  }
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
  for (const workflow of [site, ci, desktop]) {
    for (const job of Object.values(workflow.jobs)) {
      for (const step of job.steps) {
        if (!step.uses) continue;
        assert.match(step.uses, /@[a-f0-9]{40}$/);
        assert.ok(approved.has(step.uses), step.uses);
      }
    }
  }
  assertSecretsOnlyInEnv(site);
  assertSecretsOnlyInEnv(desktop);
  const build = site.jobs["build-pr"]!;
  assert.equal("environment" in build, false);
  assert.doesNotMatch(JSON.stringify(build), /\bsecrets\./);
  const credentialSteps = Object.values(site.jobs).flatMap((job) =>
    job.steps
      .filter((step) => step.env?.CLOUDFLARE_API_TOKEN)
      .map((step) => ({ job, step })),
  );
  assert.equal(credentialSteps.length, 5);
  for (const { job, step } of credentialSteps) {
    assert.ok("environment" in job);
    assert.equal(job.environment, "cloudflare-pages");
    assert.equal(
      step.env?.CLOUDFLARE_ACCOUNT_ID,
      "${{ vars.CLOUDFLARE_ACCOUNT_ID }}",
    );
    assert.equal(
      step.env?.CLOUDFLARE_API_TOKEN,
      "${{ secrets.CLOUDFLARE_PAGES_API_TOKEN }}",
    );
  }
});

test("site events and guards exclude forks and release pull requests", () => {
  assert.deepEqual(site.on, {
    push: { branches: ["main"] },
    pull_request_target: {
      types: ["opened", "synchronize", "reopened", "closed"],
      branches: ["main"],
    },
  });
  assert.deepEqual(site.permissions, {
    contents: "read",
  });
  assert.deepEqual(site.concurrency, {
    group: "site-${{ github.event.pull_request.number || github.ref }}",
    "cancel-in-progress": true,
  });
  assert.equal(
    site.jobs["deploy-main"]?.if,
    "github.ref == 'refs/heads/main' && vars.MKC_CLOUD_CUTOVER_ENABLED == 'true' && (github.event_name == 'push')",
  );
  for (const name of ["build-pr", "close-pr"]) {
    const job = site.jobs[name]!;
    const action = name === "close-pr" ? "closed" : "opened";
    const condition = job.if;
    assert.ok(condition);
    assert.match(condition, /github\.event_name == 'pull_request_target'/);
    assert.equal(allowsPullRequest(job, { action }), false);
    // The shared evaluator supplies pull_request. Check the guards with that event stub.
    const guarded = {
      ...job,
      if: condition.replace("'pull_request_target'", "'pull_request'"),
    };
    assert.equal(allowsPullRequest(guarded, { action }), true);
    assert.equal(allowsPullRequest(guarded, { action, fork: true }), false);
    assert.equal(
      allowsPullRequest(guarded, {
        action,
        branch: "release-please--branches--main",
      }),
      false,
    );
    assert.equal(
      allowsPullRequest(guarded, { action, labels: ["autorelease: pending"] }),
      false,
    );
    assert.equal(
      allowsPullRequest(guarded, {
        action: name === "close-pr" ? "opened" : "closed",
      }),
      false,
    );
  }
  assert.deepEqual(site.jobs["deploy-pr"]!.needs, ["build-pr"]);
  assert.equal(
    site.jobs["deploy-pr"]!.if,
    [
      "vars.MKC_CLOUD_CUTOVER_ENABLED == 'true'",
      "github.event_name == 'pull_request_target'",
      "github.event.pull_request.head.repo.full_name == github.repository",
      "!cancelled()",
      "needs.build-pr.result != 'skipped'",
    ].join(" && "),
  );
});

test("site jobs derive origins, build without mockups, and deploy the PR artifact", () => {
  assert.equal(site.env?.CLOUDFLARE_PROJECT_NAME, "mokly-site");
  assert.equal(site.env?.MOKLY_COMMENT_MARKER, "<!-- mokly-site -->");
  const main = site.jobs["deploy-main"]!;
  const build = site.jobs["build-pr"]!;
  const deploy = site.jobs["deploy-pr"]!;
  assert.equal(main.env?.SITE_ORIGIN, "https://${{ vars.MKC_DOMAIN }}");
  const previewOrigin =
    "https://pr-${{ github.event.pull_request.number }}.mokly-site.pages.dev";
  assert.equal(build.env?.SITE_ORIGIN, previewOrigin);
  assert.equal(deploy.env?.SITE_ORIGIN, previewOrigin);
  for (const job of [main, build, deploy]) {
    assert.equal(job["runs-on"], "ubuntu-24.04");
    const node = workflowStep(job, "Set up Node.js");
    assert.equal(node.with?.["node-version-file"], ".nvmrc");
    assert.equal(
      node.with?.["package-manager-cache"],
      false,
      "credentialed deploy jobs and PR builds restore no npm cache",
    );
    assert.equal(node.with?.cache, undefined);
    assert.equal(
      workflowStep(job, "Set up npm").run,
      "npm install --global npm@11.21.0",
    );
    assert.equal(workflowStep(job, "Install dependencies").run, "npm ci");
  }
  for (const [job, next] of [
    [main, "Deploy main site"],
    [build, "Upload site preview files"],
  ] as const) {
    const buildSite = workflowStep(job, "Build site");
    assert.equal(buildSite.run, "npm run site:build");
    assert.ok(
      job.steps.indexOf(workflowStep(job, "Install dependencies")) <
        job.steps.indexOf(buildSite),
    );
    assert.ok(
      job.steps.indexOf(buildSite) < job.steps.indexOf(workflowStep(job, next)),
    );
  }

  const production = workflowStep(main, "Deploy main site");
  const upload = workflowStep(build, "Upload site preview files");
  const download = workflowStep(deploy, "Download site preview files");
  const preview = workflowStep(deploy, "Deploy site preview");
  assert.equal(upload.with?.path, "apps/site/dist");
  assert.equal(upload.with?.name, "site-pages-preview");
  assert.equal(download.with?.name, upload.with?.name);
  assert.equal(download.with?.path, "${{ runner.temp }}/site-pages-preview");
  assert.ok(
    deploy.steps.indexOf(workflowStep(deploy, "Install dependencies")) <
      deploy.steps.indexOf(download),
  );
  assert.ok(deploy.steps.indexOf(download) < deploy.steps.indexOf(preview));
  assert.equal(preview.if, "needs.build-pr.result == 'success'");
  assert.doesNotMatch(JSON.stringify(deploy.steps), /npm run site:build/);
  for (const step of [production, preview]) {
    assert.equal(step["working-directory"], "apps/site");
    assert.match(step.run!, /--project-name "\$\{CLOUDFLARE_PROJECT_NAME\}"/);
  }
  assert.match(production.run!, /npx --no-install wrangler pages deploy dist/);
  assert.match(production.run!, /--branch main/);
  assert.match(
    preview.run!,
    /npx --no-install wrangler pages deploy "\$preview_dir"/,
  );
  assert.match(preview.run!, /preview_dir="\$RUNNER_TEMP\/site-pages-preview"/);
  assert.match(preview.run!, /branch="\$PREVIEW_BRANCH"/);
  assert.match(preview.run!, /--branch "\$\{branch\}"/);
  assert.equal(
    preview.env?.PREVIEW_BRANCH,
    "pr-${{ github.event.pull_request.number }}",
  );
});

test("missing deployment settings fail with an annotation before deployment", async (t) => {
  const configured = {
    CLOUDFLARE_ACCOUNT_ID: "test-account",
    CLOUDFLARE_API_TOKEN: "test-token",
    CLOUDFLARE_PROJECT_NAME: "mokly-site",
    MKC_DOMAIN: "example.com",
    SITE_ORIGIN: "https://example.com",
  };
  for (const name of ["deploy-main", "deploy-pr"]) {
    const step = workflowStep(
      site.jobs[name]!,
      "Validate deployment configuration",
    );
    for (const setting of Object.keys(configured)) {
      const result = await runWorkflowShell(step.run!, {
        ...configured,
        [setting]: "",
      });
      t.after(result.dispose);
      assert.equal(result.code, 1, `${name} accepted empty ${setting}`);
      assert.match(result.output, /::error/);
      assert.ok(result.output.includes(setting));
      assert.ok(!result.output.includes("test-token"));
    }
    const result = await runWorkflowShell(step.run!, configured);
    t.after(result.dispose);
    assert.equal(result.code, 0);
  }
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
