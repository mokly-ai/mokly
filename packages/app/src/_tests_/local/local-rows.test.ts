import assert from "node:assert/strict";
import test from "node:test";

import type { LocalRepository } from "../../../../desktop/src/local-bridge";
import { checkoutRows, repositoryRows } from "../../local/local-rows";

const opened: string[] = [];
const place = {
  homeFolder: "/reader",
  open: (checkoutId: string) => void opened.push(checkoutId),
};

const site: LocalRepository = {
  folder: "/reader/code/site",
  name: "site",
  configPath: "mokly.config.json",
  checkouts: [
    {
      id: "a000000000000000",
      folder: "/reader/code/site",
      branch: "main",
      origin: null,
      host: { state: "cli-missing" },
    },
    {
      id: "a000000000000001",
      folder: "/elsewhere/site-docs",
      branch: null,
      origin: null,
      host: {
        state: "running",
        version: "0.31.2",
        serve: { state: "ready", url: "http://127.0.0.1:43127" },
        branch: "docs",
      },
    },
  ],
};

test("a Local row names its checkout, says its host's word and folder, and opens it", () => {
  opened.length = 0;
  const [main, docs] = checkoutRows(site, "a000000000000001", place);
  assert.deepEqual(
    {
      title: main.title,
      form: main.form,
      detail: main.detail,
      status: main.status,
      href: main.href,
    },
    {
      title: "main",
      form: "reference",
      detail: "Stopped · ~/code/site",
      status: "neutral",
      href: "/local/a000000000000000",
    },
  );
  main.onFollow?.();
  assert.deepEqual(opened, ["a000000000000000"]);
  assert.deepEqual(
    {
      title: docs.title,
      detail: docs.detail,
      current: docs.current,
      mark: docs.mark,
      href: docs.href,
    },
    {
      title: "docs",
      detail: "Live · /elsewhere/site-docs",
      current: true,
      mark: "Current",
      href: undefined,
    },
  );

  // A stopped host starts in the window that shows it, and nowhere else.
  const stopped: LocalRepository = {
    ...site,
    checkouts: site.checkouts.map((checkout) => ({
      ...checkout,
      host: { state: "stopped" },
    })),
  };
  assert.deepEqual(
    checkoutRows(stopped, "a000000000000000", place).map((row) => row.detail),
    ["Starting · ~/code/site", "Stopped · /elsewhere/site-docs"],
  );
});

test("a repository row opens its remembered checkout, the current one says Current, and one with no checkout opens nothing", () => {
  opened.length = 0;
  const empty: LocalRepository = {
    folder: "/reader/code/empty",
    name: "empty",
    configPath: "mokly.config.json",
    checkouts: [],
  };
  const docs: LocalRepository = {
    ...site,
    folder: "/reader/code/docs",
    name: "docs",
  };
  const rows = repositoryRows(
    [site, docs, empty],
    site.folder,
    { [docs.folder]: "a000000000000001" },
    place,
  );
  assert.deepEqual(
    rows.map((row) => [row.title, row.detail, row.mark, row.href]),
    [
      ["site", "~/code/site", "Current", undefined],
      ["docs", "~/code/docs", undefined, "/local/a000000000000001"],
      ["empty", "~/code/empty", undefined, undefined],
    ],
  );
  rows[1].onFollow?.();
  assert.deepEqual(opened, ["a000000000000001"]);
});
