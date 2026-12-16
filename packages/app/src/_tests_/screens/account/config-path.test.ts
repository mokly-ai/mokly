import assert from "node:assert/strict";
import { test } from "node:test";

import { unexpectedError } from "../../../api/errors";
import type { ConfigPaths } from "../../../api/types";
import type { Resource } from "../../../data/use-resource";
import {
  chooseConfigPath,
  chooseConfigRepository,
  configPathChoice,
  configPathMode,
  configPathValue,
  customConfigPath,
  customConfigPathValue,
  detectedConfigPaths,
  editConfigPath,
  foundConfigPaths,
  initialConfigPath,
  readingConfigPaths,
  settleConfigPaths,
} from "../../../screens/account/config-path";
import type { ConfigPathState } from "../../../screens/account/config-path";

const web = "apps/web/mokly.config.json";
const emails = "packages/emails/mokly.config.json";
const ui = "packages/ui/mokly.config.json";
const several = [web, emails, ui];
const typedPath = "tools/mokly.config.json";

/** What the reader sees and what the form sends. */
function seen(state: ConfigPathState) {
  return {
    value: configPathValue(state),
    found: [...foundConfigPaths(state)],
    choice: configPathChoice(state),
    custom: customConfigPathValue(state),
    reading: readingConfigPaths(state),
  };
}

/** The select with repository `id` chosen and its read settled with `paths`. */
function settled(
  paths: readonly string[],
  id = "first",
  from = initialConfigPath(),
): ConfigPathState {
  return settleConfigPaths(chooseConfigRepository(from, id), id, paths);
}

test("with no repository chosen, Custom path holds the default and nothing is read", () => {
  assert.deepEqual(seen(initialConfigPath()), {
    value: "mokly.config.json",
    found: [],
    choice: customConfigPath,
    custom: "mokly.config.json",
    reading: false,
  });
});

test("while a chosen repository is read, the select holds nothing", () => {
  const chosen = chooseConfigRepository(initialConfigPath(), "first");
  assert.equal(configPathChoice(chosen), undefined);
  assert.equal(readingConfigPaths(chosen), true);
});

test("a result chooses its first path and lists every path", () => {
  assert.deepEqual(seen(settled(several)), {
    value: web,
    found: [web, emails, ui],
    choice: web,
    custom: "mokly.config.json",
    reading: false,
  });
});

test("an empty or failed read chooses Custom path with the default", () => {
  const failed = detectedConfigPaths({
    status: "error",
    error: unexpectedError(),
  });
  for (const paths of [[], failed ?? ["unsettled"]])
    assert.deepEqual(seen(settled(paths)), {
      value: "mokly.config.json",
      found: [],
      choice: customConfigPath,
      custom: "mokly.config.json",
      reading: false,
    });
});

test("choosing another path found sends it, and a new repository chooses again", () => {
  const picked = chooseConfigPath(settled(several), ui);
  assert.equal(configPathValue(picked), ui);
  assert.equal(configPathChoice(picked), ui);
  const second = chooseConfigRepository(picked, "second");
  assert.equal(configPathChoice(second), undefined);
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", [emails])),
    emails,
  );
});

test("choosing Custom path starts its field from the path the select held", () => {
  const custom = chooseConfigPath(
    chooseConfigPath(settled(several), emails),
    customConfigPath,
  );
  assert.equal(configPathChoice(custom), customConfigPath);
  assert.equal(customConfigPathValue(custom), emails);
  assert.equal(configPathValue(editConfigPath(custom, typedPath)), typedPath);
});

test("a typed custom path survives other choices, and Custom path brings it back", () => {
  const typed = editConfigPath(
    chooseConfigPath(settled(several), customConfigPath),
    typedPath,
  );
  const away = chooseConfigPath(typed, ui);
  assert.equal(configPathValue(away), ui);
  const back = chooseConfigPath(away, customConfigPath);
  assert.equal(configPathValue(back), typedPath);
});

test("Custom path stays chosen with its path across repositories", () => {
  const typed = editConfigPath(settled([]), typedPath);
  const second = chooseConfigRepository(typed, "second");
  assert.equal(configPathChoice(second), customConfigPath);
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", several)),
    typedPath,
  );
});

test("an untouched Custom path field starts again from the default", () => {
  const custom = chooseConfigPath(settled(several), customConfigPath);
  const picked = chooseConfigPath(custom, emails);
  const second = settled([], "second", picked);
  assert.equal(configPathChoice(second), customConfigPath);
  assert.equal(configPathValue(second), "mokly.config.json");
});

test("an untouched Custom path keeps no path from the repository left behind", () => {
  const custom = chooseConfigPath(settled(several), customConfigPath);
  assert.equal(customConfigPathValue(custom), web);
  for (const paths of [[], [ui]]) {
    const second = settled(paths, "second", custom);
    assert.equal(configPathChoice(second), customConfigPath);
    assert.equal(configPathValue(second), "mokly.config.json");
  }
});

test("a typed path that the select holds with nothing found survives a reload", () => {
  const typed = editConfigPath(
    chooseConfigPath(settled(several), customConfigPath),
    typedPath,
  );
  const none = settled([], "second", chooseConfigPath(typed, ui));
  assert.equal(configPathValue(none), typedPath);
  const restored = initialConfigPath("second", {
    configPath: configPathValue(none),
    configPathMode: configPathMode(none),
  });
  assert.equal(
    configPathValue(settleConfigPaths(restored, "second", [])),
    typedPath,
  );
});

test("choosing the path the select holds changes nothing", () => {
  const filled = settled(several);
  assert.equal(chooseConfigPath(filled, web), filled);
});

test("a result for a repository the reader has left changes nothing", () => {
  const first = chooseConfigRepository(initialConfigPath(), "first");
  const second = chooseConfigRepository(first, "second");
  const stale = settleConfigPaths(second, "first", several);
  assert.equal(stale, second);
  assert.equal(configPathValue(settleConfigPaths(stale, "second", [ui])), ui);
});

test("a second result for the same repository changes nothing", () => {
  const picked = chooseConfigPath(settled(several), ui);
  assert.equal(settleConfigPaths(picked, "first", [web]), picked);
});

test("choosing the same repository again keeps the select", () => {
  const filled = settled(several);
  assert.equal(chooseConfigRepository(filled, "first"), filled);
});

test("a restored pick that the read did not find moves to Custom path", () => {
  const restored = initialConfigPath("first", {
    configPath: typedPath,
    configPathMode: "picked",
  });
  const first = settleConfigPaths(restored, "first", several);
  assert.equal(configPathChoice(first), customConfigPath);
  assert.equal(configPathValue(first), typedPath);
});

test("the read settles with its paths, with none when it fails, and not while it runs", () => {
  const cases: {
    name: string;
    read: Resource<ConfigPaths>;
    paths: readonly string[] | undefined;
  }[] = [
    { name: "running", read: { status: "loading" }, paths: undefined },
    {
      name: "found",
      read: { status: "ready", value: { paths: several, complete: true } },
      paths: several,
    },
    {
      name: "incomplete and empty",
      read: { status: "ready", value: { paths: [], complete: false } },
      paths: [],
    },
    {
      name: "failed",
      read: { status: "error", error: unexpectedError() },
      paths: [],
    },
  ];
  for (const { name, read, paths } of cases)
    assert.deepEqual(detectedConfigPaths(read), paths, name);
});
