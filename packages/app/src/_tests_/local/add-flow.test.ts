import assert from "node:assert/strict";
import test from "node:test";

import type {
  FolderRead,
  LocalRepository,
} from "../../../../desktop/src/local-bridge";
import { afterAdd, afterRead } from "../../local/add-flow";
import type { AddAttempt, AfterAdd, AfterRead } from "../../local/add-flow";
import {
  chooseConfigPath,
  configPathChoice,
  customConfigPath,
  customConfigPathValue,
  editConfigPath,
  knownConfigPaths,
} from "../../screens/account/config-path";
import type { ConfigPathState } from "../../screens/account/config-path";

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

/** What the Config path select and its Custom path field show. */
function shown(field: ConfigPathState) {
  return {
    choice: configPathChoice(field),
    custom: customConfigPathValue(field),
  };
}

/** A read's or an add's outcome, with the select as it shows. */
function seen(outcome: AfterRead | AfterAdd | { kind: "nothing" }) {
  if (outcome.kind === "add") {
    const { field, ...rest } = outcome.attempt;
    return { kind: "add", attempt: { ...rest, field: shown(field) } };
  }
  if (outcome.kind !== "step" || outcome.step.kind !== "configurations")
    return outcome;
  const { field, ...rest } = outcome.step;
  return { kind: "step", step: { ...rest, field: shown(field) } };
}

function attempt(
  configPath: string,
  configurations = [configPath],
  field = knownConfigPaths("/reader/code/site", configurations),
): AddAttempt {
  return {
    folder: "/reader/code/site/docs",
    repositoryFolder: "/reader/code/site",
    configurations,
    field,
    configPath,
  };
}

/** The attempt with a one-path select, as `seen` shows it. */
function seenAttempt(configPath: string) {
  return {
    kind: "add",
    attempt: {
      folder: "/reader/code/site/docs",
      repositoryFolder: "/reader/code/site",
      configurations: [configPath],
      field: { choice: configPath, custom: "mokly.config.json" },
      configPath,
    },
  };
}

test("a read adds the one configuration, or the path that the added repository keeps", () => {
  assert.deepEqual(
    seen(afterRead(read(["mokly.config.json"]), [], null)),
    seenAttempt("mokly.config.json"),
  );
  assert.deepEqual(
    seen(
      afterRead(
        read(["a/mokly.config.json", "b/mokly.config.json"]),
        [known],
        null,
      ),
    ),
    seenAttempt("docs/mokly.config.json"),
  );
});

test("a read with several configurations offers them, with the first chosen", () => {
  assert.deepEqual(
    seen(
      afterRead(
        read(["mokly.config.json", "docs/mokly.config.json"]),
        [],
        null,
      ),
    ),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: ["mokly.config.json", "docs/mokly.config.json"],
        field: { choice: "mokly.config.json", custom: "mokly.config.json" },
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

test("a refused add keeps the configuration step with the select's path, marked unsaved", () => {
  const offered = ["mokly.config.json", "docs/mokly.config.json"];
  const picked = chooseConfigPath(
    knownConfigPaths("/reader/code/site", offered),
    "docs/mokly.config.json",
  );
  const sent = attempt("docs/mokly.config.json", offered, picked);
  assert.deepEqual(seen(afterAdd({ status: "unavailable" }, sent)), {
    kind: "step",
    step: {
      kind: "configurations",
      folder: "/reader/code/site/docs",
      repositoryFolder: "/reader/code/site",
      configurations: offered,
      field: { choice: "docs/mokly.config.json", custom: "mokly.config.json" },
      refusal: { kind: "unsaved" },
    },
  });
  // A path that the reader typed, and the folder does not offer, stays.
  const typed = editConfigPath(picked, "site/mokly.config.json");
  assert.deepEqual(
    seen(
      afterAdd(
        { status: "unavailable" },
        attempt("site/mokly.config.json", offered, typed),
      ),
    ),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: offered,
        field: { choice: customConfigPath, custom: "site/mokly.config.json" },
        refusal: { kind: "unsaved" },
      },
    },
  );
});

test("a path that the checkout does not track keeps the field's text, the sent path and the configurations that the shell found", () => {
  const typed = editConfigPath(
    knownConfigPaths("/reader/code/site", ["mokly.config.json"]),
    "gone/mokly.config.json ",
  );
  const sent = attempt("gone/mokly.config.json", ["mokly.config.json"], typed);
  assert.deepEqual(
    seen(
      afterAdd(
        {
          status: "configuration-missing",
          configurations: ["mokly.config.json"],
        },
        sent,
      ),
    ),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: ["mokly.config.json"],
        field: { choice: customConfigPath, custom: "gone/mokly.config.json " },
        refusal: { kind: "untracked", path: "gone/mokly.config.json" },
      },
    },
  );
  // A known path that the select held, and the shell no longer finds, moves
  // to Custom path, so the step still shows the path that it refused.
  const held = attempt("old/mokly.config.json");
  assert.deepEqual(
    seen(
      afterAdd(
        {
          status: "configuration-missing",
          configurations: ["mokly.config.json"],
        },
        held,
      ),
    ),
    {
      kind: "step",
      step: {
        kind: "configurations",
        folder: "/reader/code/site/docs",
        repositoryFolder: "/reader/code/site",
        configurations: ["mokly.config.json"],
        field: { choice: customConfigPath, custom: "old/mokly.config.json" },
        refusal: { kind: "untracked", path: "old/mokly.config.json" },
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
