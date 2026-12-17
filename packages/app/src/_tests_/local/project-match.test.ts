import assert from "node:assert/strict";
import test from "node:test";

import { ApiError } from "../../api/errors";
import type { AccountProject, Project } from "../../api/types";
import { matchesProject } from "../../local/project-match";
import type { ProjectMatchRepository } from "../../local/project-match";
import { readProjectMatch } from "../../local/project-match-read";
import { project } from "../viewer/stage-view-fixtures";

const configPath = "Mokly/mokly.config.json";
const githubCheckout: ProjectMatchRepository = {
  origin: { host: "github.com", owner: "Owner", name: "Project" },
  configPath,
};
const matched: Project = {
  ...project,
  repository: "OWNER/PROJECT",
  configPath,
};

function accountProject(id: string): AccountProject {
  return {
    id,
    name: id,
    slug: id,
    workspaceSlug: "team",
    workspaceName: "Team",
  };
}

test("the project match uses GitHub's two segments and keeps nested owners on other hosts", () => {
  assert.equal(matchesProject(githubCheckout, matched), true);
  assert.equal(
    matchesProject(
      {
        origin: { host: "gitlab.example", owner: "Group/Sub", name: "Project" },
        configPath,
      },
      { repository: "GITLAB.EXAMPLE/GROUP/sub/PROJECT", configPath },
    ),
    true,
  );
  assert.equal(
    matchesProject(githubCheckout, {
      ...matched,
      configPath: "mokly/mokly.config.json",
    }),
    false,
  );
  assert.equal(
    matchesProject(
      {
        origin: { host: "github.com", owner: "Owner", name: "Key" },
        configPath,
      },
      { repository: "Owner/Key", configPath },
    ),
    false,
  );
});

test("a GitHub remote with a nested owner matches no project", () => {
  assert.equal(
    matchesProject(
      {
        origin: { host: "github.com", owner: "group/sub", name: "project" },
        configPath,
      },
      { repository: "group/sub/project", configPath },
    ),
    false,
  );
  assert.equal(
    matchesProject(
      { origin: { host: "group", owner: "sub", name: "project" }, configPath },
      { repository: "group/sub/project", configPath },
    ),
    true,
  );
});

test("a checkout with no origin does not read account projects", async (t) => {
  const read = t.mock.fn(async () => []);
  const result = await readProjectMatch(
    { origin: null, configPath },
    {
      listAccountProjects: read,
      getProject: async () => assert.fail("unexpected project read"),
    },
  );
  assert.equal(result, null);
  assert.equal(read.mock.callCount(), 0);
});

test("project reads run up to four at a time and stop after the batch with the first match", async () => {
  const ids = ["first", "second", "third", "fourth", "fifth"];
  const answers = new Map(
    ids.map((id) => [id, Promise.withResolvers<Project>()]),
  );
  const calls: string[] = [];
  const result = readProjectMatch(githubCheckout, {
    listAccountProjects: async () => ids.map(accountProject),
    getProject(id) {
      calls.push(id);
      const answer = answers.get(id);
      assert.ok(answer, id);
      return answer.promise;
    },
  });
  await Promise.resolve();
  assert.deepEqual(calls, ["first", "second", "third", "fourth"]);
  answers.get("second")?.resolve({ ...matched, id: "second" });
  answers.get("third")?.resolve({ ...project, id: "third" });
  answers.get("fourth")?.resolve({ ...project, id: "fourth" });
  answers.get("fifth")?.resolve({ ...project, id: "fifth" });
  const first = { ...matched, id: "first" };
  answers.get("first")?.resolve(first);
  assert.deepEqual(await result, first);
  assert.deepEqual(calls, ["first", "second", "third", "fourth"]);
});

test("a match in a later batch follows an earlier batch with no match", async () => {
  const ids = ["first", "second", "third", "fourth", "fifth"];
  const calls: string[] = [];
  const result = await readProjectMatch(githubCheckout, {
    listAccountProjects: async () => ids.map(accountProject),
    async getProject(id) {
      calls.push(id);
      return id === "fifth" ? { ...matched, id } : { ...project, id };
    },
  });
  assert.deepEqual(result, { ...matched, id: "fifth" });
  assert.deepEqual(calls, ids);
});

test("a project detail that returns not-found is skipped", async () => {
  const result = await readProjectMatch(githubCheckout, {
    listAccountProjects: async () => [
      accountProject("gone"),
      accountProject("kept"),
    ],
    async getProject(id) {
      if (id === "gone")
        throw new ApiError({
          code: "not-found",
          reason: "not-found",
          requestId: "missing-1",
          message: "Missing",
          status: 404,
        });
      return { ...matched, id };
    },
  });
  assert.deepEqual(result, { ...matched, id: "kept" });
});
