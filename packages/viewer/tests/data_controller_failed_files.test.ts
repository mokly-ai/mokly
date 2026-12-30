/** Which failed detail loads still count after a publication. */

import assert from "node:assert/strict";
import { test } from "node:test";

import type { CatalogueReadModel } from "@mokly/model";

import {
  detailKey,
  type DetailRequest,
} from "../src/catalogue/detail_fences.js";

import { detailFileFixture } from "./catalogue_reader_fixture.js";
import { controllerFixture } from "./data_controller_fixture.js";
import { flush } from "./data_fakes.js";
import {
  HOME,
  HOME_URL,
  publication,
  publish,
  RETIRED,
} from "./refresh_publication_fixtures.js";

const ACTION = { path: "components/action" };

/** The index of a revision whose Action has this detail file, or is gone. */
function withAction(revision: number, detailId?: string) {
  return publication(revision, (index) => {
    if (detailId) {
      const action = index.components.find(({ path }) => path === ACTION.path);
      assert.ok(action && "detailId" in action);
      action.detailId = detailId;
      return;
    }
    index.components = [];
    index.tree = index.tree.filter(({ path }) => path !== "components");
  });
}

const FIRST = "1".repeat(64);
const SECOND = "2".repeat(64);

/** A connected shell on `path`, which wants `extra` beside its route. */
function connected(
  index: CatalogueReadModel,
  path = "/",
  extra: readonly DetailRequest[] = [],
) {
  const fixture = controllerFixture(index, { live: true, path });
  fixture.controller.connect();
  const { controller, source } = fixture;
  const want = (requests = extra) => controller.request(requests);
  want();
  return {
    ...fixture,
    want,
    /** The requests for a path so far. */
    loads: (path: string) =>
      source.details.filter(({ input }) => input.path === path).length,
    failed: (request: DetailRequest) =>
      controller.failed.has(detailKey(request)),
    async fail({ path, snapshotId }: DetailRequest) {
      source.detail(path, snapshotId).reject(new Error("offline"));
      await flush();
    },
  };
}

test("a failed load ends with its file, and an unchanged file waits for a retry", async () => {
  const shell = connected(withAction(0, FIRST), "/", [ACTION]);
  await shell.fail(ACTION);
  for (const revision of [1, 2]) {
    await publish(shell.source, withAction(revision, FIRST));
    shell.want();
    assert.equal(shell.failed(ACTION), true);
    assert.equal(shell.loads(ACTION.path), 1);
  }
  await publish(shell.source, withAction(3, SECOND));
  assert.equal(shell.failed(ACTION), false);
  shell.want();
  assert.equal(shell.loads(ACTION.path), 2);
  await shell.fail(ACTION);
  assert.equal(shell.failed(ACTION), true);
  shell.controller.retry([detailKey(ACTION)]);
  assert.equal(shell.loads(ACTION.path), 3);
});

test("a publication during a load ends it, and its late failure does not count", async () => {
  const shell = connected(withAction(0, FIRST), "/", [ACTION]);
  const first = shell.source.detail(ACTION.path);
  await publish(shell.source, withAction(1, SECOND));
  assert.equal(first.signal.aborted, true);
  shell.want();
  first.reject(new Error("offline"));
  await flush();
  assert.equal(shell.failed(ACTION), false);
  assert.equal(shell.loads(ACTION.path), 2);
});

test("a component that goes and comes back loads again, also with the file that failed", async () => {
  const shell = connected(withAction(0, FIRST), "/", [ACTION]);
  await shell.fail(ACTION);
  await publish(shell.source, withAction(1));
  // A page can still name the component, so its request fails without a file.
  shell.want();
  await shell.fail(ACTION);
  await publish(shell.source, withAction(2));
  shell.want();
  assert.equal(shell.loads(ACTION.path), 2);
  await publish(shell.source, withAction(3, FIRST));
  assert.equal(shell.failed(ACTION), false);
  shell.want();
  assert.equal(shell.loads(ACTION.path), 3);
});

test("a route whose file a refresh loaded after a failure loads again on a later visit", async () => {
  const shell = connected(publication(0), HOME_URL, [{ path: HOME }]);
  await shell.fail({ path: HOME });
  await publish(shell.source, publication(1), [
    [{ path: HOME }, { ...detailFileFixture({ path: HOME }), revision: 1 }],
  ]);
  shell.navigate("/");
  await publish(shell.source, publication(2));
  const before = shell.loads(HOME);
  shell.navigate(HOME_URL);
  assert.equal(shell.failed({ path: HOME }), false);
  assert.equal(shell.loads(HOME), before + 1);
});

test("the failure of a removed entry's file ends with its comparison", async () => {
  const url = `/view/${RETIRED.path}/?snapshot=${RETIRED.snapshotId}`;
  const shell = connected(publication(0), url, [RETIRED]);
  await shell.fail(RETIRED);
  shell.navigate("/");
  await publish(shell.source, publication(1));
  shell.navigate(url);
  assert.equal(shell.loads(RETIRED.path), 1);
  shell.navigate("/");
  await publish(
    shell.source,
    publication(2, (index) => {
      index.comparisonUrl = `mokly-viewer/diffs/generations/${SECOND}/`;
    }),
  );
  shell.navigate(url);
  assert.equal(shell.loads(RETIRED.path), 2);
});
