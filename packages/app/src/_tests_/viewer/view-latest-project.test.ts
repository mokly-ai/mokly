import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";
import { useEffect } from "react";

import { api } from "../../api/client";
import type { Publication } from "../../api/types";
import { ConfigurationProvider } from "../../data/configuration-provider";
import { referencePath } from "../../navigation/paths";
import {
  useCommitHandoff,
  useStageLatest,
} from "../../screens/viewer/commit-handoff";
import { useScreenEntry } from "../../screens/viewer/screen-entry";
import { useDraftGuard } from "../../viewer/comments/discard";
import { shownRef } from "../../viewer/entry-parts";
import { latestPollIntervalMs } from "../../viewer/latest";
import { configuration } from "../data/agent-fixtures";

import { project as anyProject } from "./agent-access-fixtures";
import { branchRow } from "./build-fixtures";
import { publication } from "./fixtures";

/*
 * An open project address follows the branch that the project would show now:
 * its default branch, `main`, or the branch with the newest ready publication
 * while `main` has none. The poll, the offer and the press on View latest
 * choose that branch as the first read does.
 */

const project = { ...anyProject, workspaceSlug: "acme", slug: "web" };
const sha = (digit: string) => digit.repeat(40);

/** Open the project's address over a repository that `publish` changes. */
async function atProject(t: TestContext, first: [string, string]) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  t.mock.getter(document, "visibilityState", () => "visible");
  const heads = new Map<string, string>();
  const published: Publication[] = [];
  const publish = (branch: string, headSha: string) => {
    const row = publication({
      id: `${branch}-${headSha.slice(0, 7)}`,
      projectId: project.id,
      branch,
      headSha,
    });
    published.unshift(row);
    heads.set(branch, headSha);
    return row;
  };
  const target = (branch: string) =>
    published.find((row) => row.branch === branch)?.id ?? null;
  // The list has two pages, and `topic` stands alone on the last one.
  const branchPage = (place: "first" | "last") =>
    Response.json({
      items: (place === "first" ? ["main", "alpha"] : ["topic"]).map((name) =>
        branchRow(name, {
          headSha: heads.get(name) ?? null,
          latestPublicationId: target(name),
        }),
      ),
      nextCursor: place === "first" ? "last" : null,
    });
  const reads: string[] = [];
  const http: Middleware = {
    onRequest({ schemaPath, request, params }) {
      const { search } = new URL(request.url);
      reads.push(schemaPath.replace("/v1/projects/{projectId}/", "") + search);
      const page = (items: unknown[]) =>
        Response.json({ items, nextCursor: null });
      switch (schemaPath) {
        case "/v1/configuration":
          return Response.json(configuration({ branchSandboxes: false }));
        case "/v1/projects/{projectId}/branches":
          return branchPage(
            new URL(request.url).searchParams.has("cursor") ? "last" : "first",
          );
        case "/v1/projects/{projectId}/publications": {
          const commit = new URL(request.url).searchParams.get("commit");
          return page(
            published.filter(
              (row) => commit === null || row.headSha === commit,
            ),
          );
        }
        case "/v1/projects/{projectId}/publications/{publicationId}":
          return Response.json(
            published.find((row) => row.id === params.path?.publicationId),
          );
        default:
          assert.fail("Unexpected API read " + schemaPath);
      }
    },
  };
  api.use(http);
  t.after(() => api.eject(http));
  const shown = publish(...first);
  const followed: string[] = [];
  const router = { push: (href: string) => void followed.push(href) };
  const { result, unmount } = renderHook(
    () => {
      const screen = useScreenEntry({
        session: undefined,
        project,
        named: {},
        pullRequests: undefined,
      });
      const { entry } = screen;
      const change = useCommitHandoff("project");
      const guard = useDraftGuard(router);
      // The catalogue installs what the address resolved.
      useEffect(() => change.installed(entry));
      const { offer } = useStageLatest({
        project,
        screen,
        shown: { entry, publicationRef: shownRef(undefined, entry) },
        installed: entry,
        change,
        guard,
        leaveSnapshot: () => undefined,
      });
      return { entry, offer };
    },
    { wrapper: ConfigurationProvider },
  );
  t.after(unmount);
  const settle = () => act(() => setImmediate());
  await settle();
  const at = (row: Publication) => ({
    kind: "publication",
    publication: row,
    reference: { kind: "branch", name: row.branch },
  });
  assert.deepEqual(result.current.entry, at(shown));
  return {
    publish,
    heads,
    followed,
    shown,
    /** What the last poll read. */
    reads,
    /** What the next poll offers, as its commit and its state. */
    async poll() {
      reads.length = 0;
      await act(async () => t.mock.timers.tick(latestPollIntervalMs));
      await settle();
      const { offer } = result.current;
      return offer && [offer.sha, offer.state];
    },
    async press() {
      await act(async () => result.current.offer?.open?.());
      await settle();
    },
    /** Expect the stage to show `row` on its branch, with nothing offered. */
    shows(row: Publication) {
      assert.deepEqual(result.current.entry, at(row));
      assert.equal(result.current.offer, undefined);
    },
  };
}

test("the first publication of the default branch is offered over another branch, and View latest shows it", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  page.shows(main);
});

test("a newer publication of the shown branch is not offered once the default branch has one", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("2"));
  page.publish("topic", sha("3"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  page.shows(main);
});

test("while the default branch has nothing ready, the newest publication of any branch is offered", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const newer = page.publish("topic", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  page.shows(newer);

  const other = page.publish("alpha", sha("3"));
  assert.deepEqual(await page.poll(), ["3333333", "ready"]);
  // The scan that found this publication read it, so no read asks for it again.
  assert.ok(!page.reads.includes("publications/{publicationId}"));
  await page.press();
  page.shows(other);
});

test("while the default branch's head has nothing ready, its ready target is offered over another branch, from one page of branches", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  const main = page.publish("main", sha("2"));
  page.heads.set("main", sha("3"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  assert.equal(
    page.reads.filter((read) => read.startsWith("branches")).length,
    1,
  );
  await page.press();
  page.shows(main);
});

test("the shown commit on the default branch is offered to nobody, and the default branch's next commit opens on that branch", async (t) => {
  const page = await atProject(t, ["topic", sha("1")]);
  page.publish("main", sha("1"));
  assert.equal(await page.poll(), undefined);
  page.shows(page.shown);

  // The head has a publication from another branch, so only the commit's own
  // address shows it on `main`.
  page.publish("alpha", sha("2"));
  page.heads.set("main", sha("2"));
  assert.deepEqual(await page.poll(), ["2222222", "ready"]);
  await page.press();
  assert.deepEqual(page.followed, [
    referencePath("acme", "web", { kind: "branch", name: "main" }, sha("2")),
  ]);
});
