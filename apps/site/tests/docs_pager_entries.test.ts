import assert from "node:assert/strict";
import test from "node:test";

import { pagerEntries } from "../src/components/docs/pager-entries.js";
import { DOCS_OVERVIEW, DOCS_PAGES } from "../src/docs/pages.js";

function description(id: string): string {
  const found = DOCS_PAGES.find((entry) => entry.id === id);
  assert.ok(found, `${id} is a documentation page`);
  return found.description;
}

test("previous and next name each neighbour's section, title and description", () => {
  assert.deepEqual(pagerEntries("/docs/start/install/"), {
    next: {
      description: description("start/configure"),
      route: "/docs/start/configure/",
      section: "Getting started",
      title: "Configure",
    },
    previous: {
      description: description("start/set-up-with-an-agent"),
      route: "/docs/start/set-up-with-an-agent/",
      section: "Getting started",
      title: "Set up with an agent",
    },
  });
  assert.deepEqual(pagerEntries("/docs/start/set-up-with-an-agent/").previous, {
    description: DOCS_OVERVIEW.description,
    route: "/docs/",
    section: "Documentation",
    title: "Getting started",
  });
  assert.deepEqual(pagerEntries("/docs/").next, {
    description: description("start/set-up-with-an-agent"),
    route: "/docs/start/set-up-with-an-agent/",
    section: "Getting started",
    title: "Set up with an agent",
  });
  assert.equal(pagerEntries("/docs/").previous, undefined);
});
