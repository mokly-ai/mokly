import assert from "node:assert/strict";
import test from "node:test";

import type {
  FolderRead,
  LocalRepository,
} from "../../../../desktop/src/local-bridge";
import { afterAdd, afterRead } from "../../local/add-flow";
import type { AddAttempt } from "../../local/add-flow";

function read(configurations: string[]): FolderRead {
  return {
    status: "read",
    folder: "/reader/code/site/docs",
    repositoryFolder: "/reader/code/site",
    name: "site",
    configurations,
  };
}

const known: LocalRepository = {
  folder: "/reader/code/site",
  name: "site",
  configPath: "docs/mokly.config.json",
  checkouts: [],
};

function attempt(configPath: string): AddAttempt {
  return {
    folder: "/reader/code/site/docs",
    repositoryFolder: "/reader/code/site",
    configurations: [configPath],
    chosen: configPath,
    configPath,
  };
}

test("a read adds the one configuration, or the path that the added repository keeps", () => {
  assert.deepEqual(afterRead(read(["mokly.config.json"]), [], null), {
    kind: "add",
    attempt: attempt("mokly.config.json"),
  });
  assert.deepEqual(
    afterRead(
      read(["a/mokly.config.json", "b/mokly.config.json"]),
      [known],
      null,
    ),
    { kind: "add", attempt: attempt("docs/mokly.config.json") },
  );
});

test("a read with several configurations offers them, with the first chosen", () => {
  assert.deepEqual(
    afterRead(read(["mokly.config.json", "docs/mokly.config.json"]), [], null),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: ["mokly.config.json", "docs/mokly.config.json"],
        chosen: "mokly.config.json",
        refusal: null,
      },
    },
  );
});

test("a read leads to the step of a folder that does not add, or to nothing after a cancel", () => {
  assert.deepEqual(afterRead(read([]), [], null), {
    kind: "step",
    step: { kind: "no-configuration", folder: "/reader/code/site/docs" },
  });
  assert.deepEqual(
    afterRead(
      { status: "not-repository", folder: "/reader/downloads" },
      [],
      null,
    ),
    {
      kind: "step",
      step: { kind: "not-repository", folder: "/reader/downloads" },
    },
  );
  assert.deepEqual(afterRead({ status: "unavailable" }, [], "/reader/x"), {
    kind: "step",
    step: { kind: "unreadable", folder: "/reader/x" },
  });
  assert.deepEqual(afterRead({ status: "cancelled" }, [], null), {
    kind: "nothing",
  });
});

test("an added repository opens the chosen folder's checkout, else its main worktree", () => {
  const repository: LocalRepository = {
    ...known,
    checkouts: [
      {
        id: "a000000000000000",
        folder: "/reader/code/site",
        branch: "main",
        origin: null,
        host: { state: "stopped" },
      },
    ],
  };
  const sent = attempt("mokly.config.json");
  assert.deepEqual(
    afterAdd(
      { status: "added", repository, checkoutId: "a000000000000009" },
      sent,
    ),
    { kind: "open", checkoutId: "a000000000000009" },
  );
  assert.deepEqual(
    afterAdd({ status: "added", repository, checkoutId: null }, sent),
    { kind: "open", checkoutId: "a000000000000000" },
  );
});

test("a refused add keeps the configuration step with the field's text, marked unsaved", () => {
  const sent = {
    ...attempt("docs/mokly.config.json"),
    configurations: ["mokly.config.json", "docs/mokly.config.json"],
  };
  assert.deepEqual(afterAdd({ status: "unavailable" }, sent), {
    kind: "step",
    step: {
      kind: "configurations",
      folder: "/reader/code/site/docs",
      repositoryFolder: "/reader/code/site",
      configurations: ["mokly.config.json", "docs/mokly.config.json"],
      chosen: "docs/mokly.config.json",
      refusal: { kind: "unsaved" },
    },
  });
  // A path that the reader typed, and the folder does not offer, stays.
  assert.deepEqual(
    afterAdd(
      { status: "unavailable" },
      {
        ...sent,
        chosen: "site/mokly.config.json",
        configPath: "site/mokly.config.json",
      },
    ),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: ["mokly.config.json", "docs/mokly.config.json"],
        chosen: "site/mokly.config.json",
        refusal: { kind: "unsaved" },
      },
    },
  );
});

test("a path that the checkout does not track keeps the field's text, the sent path and the configurations that the shell found", () => {
  const sent = {
    ...attempt("gone/mokly.config.json"),
    chosen: "gone/mokly.config.json ",
  };
  assert.deepEqual(
    afterAdd(
      {
        status: "configuration-missing",
        configurations: ["mokly.config.json"],
      },
      sent,
    ),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: ["mokly.config.json"],
        chosen: "gone/mokly.config.json ",
        refusal: { kind: "untracked", path: "gone/mokly.config.json" },
      },
    },
  );
  assert.deepEqual(
    afterAdd({ status: "configuration-missing", configurations: [] }, sent),
    {
      kind: "step",
      step: { kind: "no-configuration", folder: "/reader/code/site/docs" },
    },
  );
});
