import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CatalogueReadError,
  catalogueArtifactOrigin,
  catalogueReads,
  readIndex,
  type CatalogueTransport,
} from "../../viewer/catalogue-source.web";

import {
  host,
  indexFile,
  response,
  root,
  withFields,
} from "./catalogue-source-fixture";
import { removed } from "./fixtures";

test("a private index is read with the confirmed cookie from its own origin", async () => {
  const { calls, transport } = host({ "/mokly-viewer/index.json": indexFile });
  const read = await readIndex(root, true, transport);
  assert.deepEqual(calls, [
    { path: "/mokly-viewer/index.json", credentials: "include" },
  ]);
  assert.equal(read.schemaVersion, 11);
  // The removed record the address-state tests select is one this release
  // really publishes, so those tests name an identity rather than a shape.
  assert.ok(
    read.removedEntries.some(
      ({ entry, snapshotId }) =>
        entry.path === removed.screen && snapshotId === removed.snapshotId,
    ),
  );
});

test("a public index read omits ambient credentials", async () => {
  const { calls, transport } = host({ "/mokly-viewer/index.json": indexFile });
  await readIndex(root, false, transport);
  assert.equal(calls[0]?.credentials, "omit");
});

const request = {
  origin: "https://p-publication.example",
  credentialed: false,
  projectId: "project",
  publicationId: "publication",
};

for (const version of [10, 12]) {
  test(`index v${version} is a version failure with the readers' diagnostic`, async () => {
    const changed = withFields(indexFile, { schemaVersion: version });
    const { transport } = host({ "/mokly-viewer/index.json": changed });
    assert.deepEqual(await catalogueReads(transport).index(request), {
      failure: {
        details: `Unsupported Mokly catalogue version ${version}; this viewer supports version 11.`,
      },
    });
  });
}

test("a malformed or missing index fails the read, not the version gate", async () => {
  const malformed: CatalogueTransport = async () => {
    const answer = response(
      new URL("mokly-viewer/index.json", root).href,
      200,
      indexFile,
    );
    answer.json = async () => JSON.parse("{");
    return answer;
  };
  await assert.rejects(catalogueReads(malformed).index(request), SyntaxError);
  const missing = host({}, { "/mokly-viewer/index.json": [404] });
  await assert.rejects(catalogueReads(missing.transport).index(request), {
    name: "CatalogueReadError",
    status: 404,
  });
});

test("an answer from another origin is refused", async () => {
  const redirected: CatalogueTransport = async () =>
    response(
      "https://attacker.example/mokly-viewer/index.json",
      200,
      indexFile,
    );
  await assert.rejects(readIndex(root, true, redirected), CatalogueReadError);
});

test("only a plain HTTP catalogue origin is accepted", () => {
  assert.equal(
    catalogueArtifactOrigin("https://p-publication.example").href,
    "https://p-publication.example/",
  );
  for (const value of [
    "file:///tmp/catalogue",
    "https://user:p@example.test/",
    "https://p.example.test/path",
    "https://p.example.test/?token=secret",
    "https://p.example.test/#fragment",
  ]) {
    assert.throws(() => catalogueArtifactOrigin(value));
  }
});
