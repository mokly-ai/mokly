import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { parse } from "yaml";

interface Step {
  env?: Record<string, string>;
  with?: { script?: string };
}

const marker = "<!-- mokly-preview -->";

/** The mokabook steps of the report and close jobs of the PR workflow. */
async function previewSteps(): Promise<Step[]> {
  const workflow = parse(
    await fs.readFile(".github/workflows/pr-previews.yml", "utf8"),
  ) as { jobs: Record<string, { steps: Step[] }> };
  return [
    ...workflow.jobs.report!.steps.filter(
      (step) => step.env?.MOKLY_COMMENT_MARKER === marker,
    ),
    ...workflow.jobs["close-preview"]!.steps,
  ];
}

test("preview comments update only the Actions bot and report the PR head", async () => {
  const scripts = (await previewSteps()).filter(
    (step) => step.env?.RUN_STATUS || step.env?.CLEANUP_STATUS,
  );
  assert.equal(scripts.length, 2);
  const AsyncFunction = Object.getPrototypeOf(async () => {})
    .constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>;
  for (const step of scripts) {
    assert.ok(step.with?.script);
    const updates: Array<{ comment_id: number; body: string }> = [];
    const github = {
      paginate: async () => [
        {
          id: 1,
          user: { type: "Bot", login: "unrelated[bot]" },
          body: `${marker}\nforeign`,
        },
        {
          id: 2,
          user: { type: "Bot", login: "github-actions[bot]" },
          body: `${marker}\nowned`,
        },
      ],
      rest: {
        issues: {
          listComments: () => {},
          updateComment: async (update: {
            comment_id: number;
            body: string;
          }) => {
            updates.push(update);
          },
          createComment: async () => {
            assert.fail("the owned comment exists");
          },
        },
      },
    };
    await new AsyncFunction("process", "github", "context", step.with.script)(
      {
        env: {
          MOKLY_COMMENT_MARKER: marker,
          RUN_STATUS: "success",
          PREVIEW_BRANCH: "pr-3",
          PREVIEW_URL: "https://pr-3.example.com",
          CLEANUP_STATUS: "deleted",
          PULL_REQUEST: "3",
          HEAD_SHA: "actual-head",
        },
      },
      github,
      {
        // Both jobs run on the workflow_run event of the build workflow.
        payload: { workflow_run: { head_sha: "actual-head" } },
        sha: "synthetic-merge",
        serverUrl: "https://github.com",
        repo: { owner: "team", repo: "site" },
        runId: 7,
      },
    );
    assert.equal(updates[0]?.comment_id, 2);
    if (step.env?.RUN_STATUS) {
      assert.match(updates[0]!.body, /actual-head/);
      assert.ok(!updates[0]!.body.includes("synthetic-merge"));
      assert.match(
        updates[0]!.body,
        /Workflow: https:\/\/github\.com\/team\/site\/actions\/runs\/7$/mu,
      );
    }
  }
});

test("a Pages preview create that GitHub saves twice leaves one comment", async () => {
  // A retried create saves a second copy when GitHub loses the first reply.
  const step = (await previewSteps()).find(
    (candidate) => candidate.env?.RUN_STATUS,
  );
  assert.ok(step?.with?.script);
  const AsyncFunction = Object.getPrototypeOf(async () => {})
    .constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>;
  const comments: Array<{ id: number; user: { login: string }; body: string }> =
    [];
  const github = {
    paginate: async () => [...comments],
    rest: {
      issues: {
        listComments: () => {},
        updateComment: async () => {
          assert.fail("no owned comment exists before the create");
        },
        createComment: async ({ body }: { body: string }) => {
          for (const id of [5, 6])
            comments.push({ id, user: { login: "github-actions[bot]" }, body });
        },
        deleteComment: async ({ comment_id }: { comment_id: number }) => {
          comments.splice(
            comments.findIndex((comment) => comment.id === comment_id),
            1,
          );
        },
      },
    },
  };
  await new AsyncFunction("process", "github", "context", step.with.script)(
    {
      env: {
        MOKLY_COMMENT_MARKER: marker,
        RUN_STATUS: "success",
        PREVIEW_BRANCH: "pr-3",
        PREVIEW_URL: "https://pr-3.example.com",
        PULL_REQUEST: "3",
        HEAD_SHA: "actual-head",
      },
    },
    github,
    {
      payload: { workflow_run: { head_sha: "actual-head" } },
      serverUrl: "https://github.com",
      repo: { owner: "team", repo: "site" },
      runId: 7,
    },
  );
  assert.deepEqual(
    comments.map((comment) => comment.id),
    [5],
  );
});

test("a build failure reports its status and links its build run", async () => {
  const step = (await previewSteps()).find(
    (candidate) => candidate.env?.RUN_STATUS,
  );
  assert.ok(step?.with?.script);
  const AsyncFunction = Object.getPrototypeOf(async () => {})
    .constructor as new (
    ...args: string[]
  ) => (...args: unknown[]) => Promise<void>;
  const bodies: string[] = [];
  const github = {
    paginate: async () => [
      { id: 2, user: { login: "github-actions[bot]" }, body: marker },
    ],
    rest: {
      issues: {
        listComments: () => {},
        updateComment: async ({ body }: { body: string }) => {
          bodies.push(body);
        },
      },
    },
  };
  // A failed build gives no deploy, so it has no preview URL or branch.
  await new AsyncFunction("process", "github", "context", step.with.script)(
    {
      env: {
        MOKLY_COMMENT_MARKER: marker,
        RUN_STATUS: "failure",
        RUN_URL: "https://github.com/team/site/actions/runs/5",
        PULL_REQUEST: "3",
        HEAD_SHA: "actual-head",
      },
    },
    github,
    {
      serverUrl: "https://github.com",
      repo: { owner: "team", repo: "site" },
      runId: 7,
    },
  );
  assert.deepEqual(bodies, [
    [
      marker,
      "### Mokly preview",
      "",
      "Status: **failure**",
      "- Preview: unavailable",
      "- Cloudflare branch: unknown",
      "- Commit: actual-head",
      "- Workflow: https://github.com/team/site/actions/runs/5",
    ].join("\n"),
  ]);
});
