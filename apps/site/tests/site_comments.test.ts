import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";

import { readWorkflow, workflowStep } from "./helpers/workflow.js";

const workflow = await readWorkflow("pr-previews.yml");
const marker = workflow.jobs["close-site"]!.env!.MOKLY_COMMENT_MARKER!;
const deploy = workflowStep(workflow.jobs.report!, "Report the site preview");
const close = workflowStep(
  workflow.jobs["close-site"]!,
  "Mark preview inactive",
);

interface Comment {
  body: string;
  id: number;
  user: { type: string };
}

test("site creates one bot comment then updates its deployment status", async () => {
  // The comment reports every result of a Site run, but only while the pull
  // request is still open at the commit that the check step matched.
  assert.equal(
    deploy.if,
    "github.event.workflow_run.name == 'Site' && steps.open.outputs.current == 'true'",
  );
  assert.equal(deploy.env?.MOKLY_COMMENT_MARKER, marker);
  assert.equal(
    deploy.env?.RUN_STATUS,
    "${{ needs.check.outputs.action == 'deploy' && needs.deploy-site.result || github.event.workflow_run.conclusion }}",
  );
  assert.equal(
    deploy.env?.PREVIEW_URL,
    "https://${{ needs.check.outputs.branch }}.mokly-site.pages.dev",
  );
  assert.equal(
    deploy.env?.APP_URL,
    "https://${{ needs.check.outputs.branch }}.preview.${{ vars.MKC_DOMAIN }}/sign-in",
  );
  assert.equal(deploy.env?.PULL_REQUEST, "${{ needs.check.outputs.number }}");
  assert.equal(deploy.env?.HEAD_SHA, "${{ needs.check.outputs.head-sha }}");
  const comments: Comment[] = [
    { body: marker, id: 1, user: { type: "User" } },
    { body: "<!-- mokly-preview -->", id: 2, user: { type: "Bot" } },
  ];
  let created = 0;
  let updated = 0;
  for (const status of ["success", "failure", "cancelled"]) {
    const calls = await runComment(String(deploy.with?.script), comments, {
      RUN_STATUS: status,
    });
    created += calls.created;
    updated += calls.updated;
    const body = comments[2]!.body;
    assert.match(body, /<!-- mokly-site -->/);
    assert.ok(body.includes(`Status: **${status}**`));
    assert.match(body, /https:\/\/pr-71\.mokly-site\.pages\.dev/);
    assert.match(
      body,
      /Open the app for this pull request: https:\/\/pr-71\.preview\.example\.com\/sign-in/,
    );
    assert.match(body, /Commit: test-commit/);
    assert.match(
      body,
      /https:\/\/github\.com\/mokly-ai\/mokly-cloud\/actions\/runs\/123/,
    );
  }
  assert.equal(created, 1);
  assert.equal(updated, 2);
  assert.equal(comments[0]!.body, marker);
  assert.equal(comments[1]!.body, "<!-- mokly-preview -->");
});

test("close updates only an existing site comment and preserves failures", async () => {
  assert.equal(
    close.if,
    "always() && steps.still-closed.outputs.current == 'true'",
  );
  assert.equal(
    close.env?.CLEANUP_STATUS,
    "${{ steps.cleanup.outputs.status }}",
  );
  assert.equal(close.env?.PULL_REQUEST, "${{ needs.check.outputs.number }}");
  const comments = [{ body: marker, id: 3, user: { type: "Bot" } }];
  const calls = await runComment(String(close.with?.script), comments, {
    CLEANUP_STATUS:
      "retained: failed to delete 1 Cloudflare deployment(s); deleted 2",
  });
  assert.equal(calls.created, 0);
  assert.equal(calls.updated, 1);
  assert.match(comments[0]!.body, /Status: \*\*inactive\*\*/);
  assert.match(comments[0]!.body, /retained: failed to delete 1/);
  assert.match(comments[0]!.body, /Cloudflare branch: pr-71/);
  assert.match(comments[0]!.body, /actions\/runs\/123/);
  const absent = await runComment(String(close.with?.script), [], {});
  assert.deepEqual(absent, { created: 0, updated: 0 });
  await runComment(String(close.with?.script), comments, {});
  assert.match(comments[0]!.body, /retained: cleanup status unavailable/);
});

test("a create that GitHub saves twice leaves one site comment", async () => {
  // A retried create saves a second copy when GitHub loses the first reply.
  const comments: Comment[] = [];
  const calls = await runComment(
    String(deploy.with?.script),
    comments,
    { RUN_STATUS: "success" },
    2,
  );
  assert.equal(calls.created, 1);
  assert.deepEqual(
    comments.map((comment) => comment.id),
    [3],
  );
  assert.match(comments[0]!.body, /Status: \*\*success\*\*/);
});

test("a site build failure links its build run", async () => {
  const comments: Comment[] = [{ body: marker, id: 3, user: { type: "Bot" } }];
  await runComment(String(deploy.with?.script), comments, {
    RUN_STATUS: "failure",
    RUN_URL: "https://github.com/mokly-ai/mokly-cloud/actions/runs/99",
  });
  assert.ok(comments[0]!.body.includes("Status: **failure**"));
  assert.match(
    comments[0]!.body,
    /^- Workflow: https:\/\/github\.com\/mokly-ai\/mokly-cloud\/actions\/runs\/99$/mu,
  );
  assert.doesNotMatch(comments[0]!.body, /actions\/runs\/123/u);
});

async function runComment(
  script: string,
  comments: Comment[],
  environment: Record<string, string>,
  copies = 1,
) {
  const calls = { created: 0, updated: 0 };
  const issues = {
    listComments: "list-comments",
    async createComment(input: { body: string; issue_number: number }) {
      assert.equal(input.issue_number, 71);
      calls.created++;
      for (let copy = 0; copy < copies; copy++)
        comments.push({
          body: input.body,
          id: 3 + copy,
          user: { type: "Bot" },
        });
    },
    async deleteComment(input: { comment_id: number }) {
      const index = comments.findIndex(
        (entry) => entry.id === input.comment_id,
      );
      assert.notEqual(index, -1);
      comments.splice(index, 1);
    },
    async updateComment(input: { body: string; comment_id: number }) {
      calls.updated++;
      const comment = comments.find((entry) => entry.id === input.comment_id);
      assert.ok(comment);
      comment.body = input.body;
    },
  };
  await runInNewContext(`(async () => { ${script} })()`, {
    context: {
      payload: { workflow_run: { head_sha: "test-commit" } },
      repo: { owner: "mokly-ai", repo: "mokly-cloud" },
      runId: 123,
      serverUrl: "https://github.com",
    },
    github: {
      paginate: async (method: string, input: { issue_number: number }) => {
        assert.equal(method, "list-comments");
        assert.equal(input.issue_number, 71);
        return comments;
      },
      rest: { issues },
    },
    process: {
      env: {
        MOKLY_COMMENT_MARKER: marker,
        APP_URL: "https://pr-71.preview.example.com/sign-in",
        HEAD_SHA: "test-commit",
        PREVIEW_BRANCH: "pr-71",
        PREVIEW_URL: "https://pr-71.mokly-site.pages.dev",
        PULL_REQUEST: "71",
        ...environment,
      },
    },
  });
  return calls;
}
