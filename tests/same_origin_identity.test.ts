import assert from "node:assert/strict";
import test from "node:test";

import { registerFrameSession } from "../packages/frame/dist/adapters/frame_session.js";
import { recordedFrameResource } from "../packages/frame/dist/adapters/same_origin_access.js";
import {
  assignedFrameResource,
  createMountAuthentication,
  normalizedHtmlPath,
  sameFrameResource,
} from "../packages/frame/dist/adapters/same_origin_identity.js";
import { initialFrameLoad } from "../packages/frame/dist/adapters/same_origin_load.js";
import {
  documentDouble,
  withMembers,
} from "../packages/frame/tests/document_members.js";

test("resource identity retains origin, path and query while excluding hash", () => {
  const expected = new URL(
    "https://app.test/static/screen?revision=2#expected",
  );

  assert.equal(
    sameFrameResource(
      "https://app.test/static/screen.html?revision=2#actual",
      expected,
    ),
    true,
  );
  assert.equal(
    sameFrameResource(
      "https://other.test/static/screen.html?revision=2",
      expected,
    ),
    false,
  );
  assert.equal(
    sameFrameResource(
      "https://user:secret@app.test/static/screen.html?revision=2",
      expected,
    ),
    false,
  );
  assert.equal(
    sameFrameResource(
      "https://app.test/static/screen.html?revision=3",
      expected,
    ),
    false,
  );
  assert.equal(normalizedHtmlPath("/static/screen.html"), "/static/screen");
  assert.equal(normalizedHtmlPath("/static/screen.htm"), "/static/screen.htm");
});

for (const suffix of ["/index.html", "/", ""]) {
  test(`page frame authentication accepts the directory form ${suffix || "without slash"}`, () => {
    const pathname = `/static/mokly-generated/docs/guide${suffix}`;
    const expected = new URL(
      "https://app.test/static/mokly-generated/docs/guide/index.html",
    );
    const fixture = fakeFrame();
    fixture.attributes.set("src", pathname);
    registerFrameSession(fixture.frame, {
      sources: [expected.href],
    });
    const current = fakeDocument(fixture.frame, `https://app.test${pathname}`);
    withMembers(current, { readyState: "complete" });
    assert.equal(
      sameFrameResource(`https://app.test${pathname}`, expected),
      true,
    );
    assert.equal(assignedFrameResource(fixture.frame, expected), true);
    assert.equal(
      recordedFrameResource(fixture.frame, `https://app.test${pathname}`),
      true,
    );
    assert.equal(
      initialFrameLoad(
        fixture.frame,
        current,
        expected,
        createMountAuthentication(fixture.frame, current, expected),
      ) === "adopt",
      true,
    );
    assert.equal(
      sameFrameResource(
        "https://app.test/static/mokly-generated/docs/guide/index",
        expected,
      ),
      false,
    );
    assert.equal(
      sameFrameResource(`https://other.test${pathname}`, expected),
      false,
    );
    assert.equal(
      sameFrameResource(`https://app.test${pathname}?other=1`, expected),
      false,
    );
  });
}

test("assigned frame resources resolve against the owner document", () => {
  const fixture = fakeFrame("https://app.test/catalogue/index.html");
  const expected = new URL(
    "https://app.test/static/screen?revision=2#expected",
  );

  fixture.attributes.set("src", "../../static/screen.html?revision=2#assigned");
  assert.equal(assignedFrameResource(fixture.frame, expected), true);
  fixture.attributes.set("src", "https://other.test/static/screen.html");
  assert.equal(assignedFrameResource(fixture.frame, expected), false);
  fixture.attributes.set("src", "http://[");
  assert.equal(assignedFrameResource(fixture.frame, expected), false);
});

test("the first mount authenticates a matching immediate document", () => {
  const owning = fakeFrame();
  const other = fakeFrame();
  const expected = new URL("https://app.test/static/screen.html?revision=2");
  const mismatched = fakeDocument(other.frame, expected.href);
  const recorded = fakeDocument(owning.frame, expected.href);
  const authentication = createMountAuthentication(
    owning.frame,
    recorded,
    expected,
  );

  assert.equal(
    authentication.authenticateAssignedDocument(mismatched, expected),
    undefined,
  );
  assert.equal(
    authentication.authenticateAssignedDocument(
      recorded,
      new URL("https://app.test/static/other.html?revision=2"),
    ),
    undefined,
  );
  assert.equal(
    authentication.authenticateAssignedDocument(recorded, expected),
    recorded,
  );
});

test("only a recorded immediate document transfers to a later mount", () => {
  const owning = fakeFrame();
  const other = fakeFrame();
  const expected = new URL("https://app.test/static/screen.html?revision=2");
  const recorded = fakeDocument(owning.frame, expected.href);
  const first = createMountAuthentication(owning.frame, recorded, expected);

  assert.equal(
    first.authenticateAssignedDocument(recorded, expected),
    recorded,
  );
  assert.equal(
    createMountAuthentication(owning.frame, recorded, expected)
      .transferredDocument,
    recorded,
  );
  assert.equal(
    createMountAuthentication(other.frame, recorded, expected)
      .transferredDocument,
    undefined,
  );
});

test("a later mount excludes its exact unrecorded starting document", () => {
  const fixture = fakeFrame();
  const firstUrl = new URL("https://app.test/static/first.html");
  const nextUrl = new URL("https://app.test/static/next.html?revision=2");
  const starting = fakeDocument(fixture.frame, firstUrl.href);
  const first = createMountAuthentication(fixture.frame, starting, firstUrl);
  assert.equal(
    first.authenticateAssignedDocument(starting, firstUrl),
    starting,
  );

  const unowned = fakeDocument(fixture.frame, nextUrl.href);
  const replacement = createMountAuthentication(
    fixture.frame,
    unowned,
    nextUrl,
  );
  assert.equal(replacement.transferredDocument, undefined);
  assert.equal(
    replacement.authenticateAssignedDocument(unowned, nextUrl),
    undefined,
  );

  const loaded = fakeDocument(fixture.frame, nextUrl.href);
  assert.equal(
    replacement.authenticateAssignedDocument(loaded, nextUrl),
    loaded,
  );
});

function fakeFrame(baseURI = "https://app.test/") {
  const attributes = new Map<string, string>();
  const frame = {
    getAttribute: (name: string) => attributes.get(name) ?? null,
    ownerDocument: { baseURI },
  } as unknown as HTMLIFrameElement;
  return { attributes, frame };
}

function fakeDocument(frame: HTMLIFrameElement, url: string): Document {
  return documentDouble({
    URL: url,
    defaultView: { frameElement: frame },
  });
}
