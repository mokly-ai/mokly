import assert from "node:assert/strict";
import { test } from "node:test";

import { unexpectedError } from "../../../api/errors";
import type { ConfigPaths } from "../../../api/types";
import type { Resource } from "../../../data/use-resource";
import {
  blurConfigPath,
  chooseConfigRepository,
  configPathValue,
  detectedConfigPaths,
  editConfigPath,
  focusConfigPath,
  foundConfigPaths,
  initialConfigPath,
  pickConfigPath,
  readingConfigPaths,
  selectedConfigPath,
  settleConfigPaths,
} from "../../../screens/account/config-path";
import type { ConfigPathState } from "../../../screens/account/config-path";

const web = "apps/web/mokly.config.json";
const emails = "packages/emails/mokly.config.json";
const ui = "packages/ui/mokly.config.json";
const several = [web, emails, ui];

/** What the reader sees: the value, the row, its selection and the loader. */
function seen(state: ConfigPathState) {
  return {
    value: configPathValue(state),
    found: [...foundConfigPaths(state)],
    selected: selectedConfigPath(state),
    reading: readingConfigPaths(state),
  };
}

/** The field with repository `id` chosen and its read settled with `paths`. */
function settled(
  paths: readonly string[],
  id = "first",
  from = initialConfigPath(),
): ConfigPathState {
  return settleConfigPaths(chooseConfigRepository(from, id), id, paths);
}

test("an untouched field holds the default, offers nothing and reads nothing", () => {
  assert.deepEqual(seen(initialConfigPath()), {
    value: "mokly.config.json",
    found: [],
    selected: undefined,
    reading: false,
  });
});

test("a chosen repository is read with the default in the field", () => {
  const chosen = chooseConfigRepository(initialConfigPath(), "first");
  assert.deepEqual(seen(chosen), {
    value: "mokly.config.json",
    found: [],
    selected: undefined,
    reading: true,
  });
});

test("a result fills an unedited field with its first path and offers every path", () => {
  assert.deepEqual(seen(settled(several)), {
    value: web,
    found: [web, emails, ui],
    selected: web,
    reading: false,
  });
});

test("one detected path fills the field and offers nothing", () => {
  assert.deepEqual(seen(settled([web])), {
    value: web,
    found: [],
    selected: web,
    reading: false,
  });
});

test("a manual edit survives a later result, whose row selects nothing", () => {
  const chosen = chooseConfigRepository(initialConfigPath(), "first");
  const edited = editConfigPath(chosen, "custom/mokly.config.json");
  assert.deepEqual(seen(settleConfigPaths(edited, "first", several)), {
    value: "custom/mokly.config.json",
    found: [web, emails, ui],
    selected: undefined,
    reading: false,
  });
});

test("an answer that lands while the field has focus waits, and fills on blur", () => {
  const chosen = chooseConfigRepository(initialConfigPath(), "first");
  const focused = focusConfigPath(chosen, "mokly.config.json");
  const waiting = settleConfigPaths(focused, "first", several);
  assert.deepEqual(
    seen(waiting),
    {
      value: "mokly.config.json",
      found: [web, emails, ui],
      selected: undefined,
      reading: false,
    },
    "the row shows at once, and the field keeps its text",
  );
  assert.deepEqual(seen(blurConfigPath(waiting)), {
    value: web,
    found: [web, emails, ui],
    selected: web,
    reading: false,
  });
});

test("an answer that waits for the blur is dropped when the reader types", () => {
  const chosen = chooseConfigRepository(initialConfigPath(), "first");
  const focused = focusConfigPath(chosen, "mokly.config.json");
  const waiting = settleConfigPaths(focused, "first", several);
  const typed = editConfigPath(waiting, "custom/mokly.config.json");
  const left = blurConfigPath(typed);
  assert.equal(configPathValue(left), "custom/mokly.config.json");
  assert.equal(selectedConfigPath(left), undefined);
  assert.equal(
    configPathValue(settleConfigPaths(left, "first", [ui])),
    "custom/mokly.config.json",
    "a repeated answer does not fill it either",
  );
});

test("a repository change resets an unedited field at once and reads again", () => {
  const second = chooseConfigRepository(settled(several), "second");
  assert.deepEqual(
    seen(second),
    {
      value: "mokly.config.json",
      found: [],
      selected: undefined,
      reading: true,
    },
    "the path detected in the first repository is not kept for the second",
  );
  assert.deepEqual(seen(settleConfigPaths(second, "second", [ui])), {
    value: ui,
    found: [],
    selected: ui,
    reading: false,
  });
});

test("a repository change keeps an edited field, and its result does not fill it", () => {
  const edited = editConfigPath(settled(several), "custom/mokly.config.json");
  const second = chooseConfigRepository(edited, "second");
  assert.equal(configPathValue(second), "custom/mokly.config.json");
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", [ui])),
    "custom/mokly.config.json",
  );
});

test("pressing another path fills the field, moves the selection and keeps the row", () => {
  const pressed = pickConfigPath(settled(several), ui);
  assert.deepEqual(seen(pressed), {
    value: ui,
    found: [web, emails, ui],
    selected: ui,
    reading: false,
  });
  const second = chooseConfigRepository(pressed, "second");
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", [emails])),
    emails,
    "a press is a fill, so the next repository fills again",
  );
});

test("a saved pick survives the read in its own repository and resets on a new choice", () => {
  const restored = initialConfigPath("first", {
    configPath: ui,
    configPathMode: "picked",
  });
  const first = settleConfigPaths(restored, "first", several);
  assert.equal(selectedConfigPath(first), ui);
  const second = chooseConfigRepository(first, "second");
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", [emails])),
    emails,
  );
});

test("pressing the selected path changes nothing", () => {
  const typed = editConfigPath(settled(several), emails);
  assert.equal(selectedConfigPath(typed), emails);
  const pressed = pickConfigPath(typed, emails);
  assert.equal(pressed, typed);
  const second = chooseConfigRepository(pressed, "second");
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", [ui])),
    emails,
    "the typed path stays the reader's own",
  );
});

test("pressing another path after an edit lets the next repository fill", () => {
  const edited = editConfigPath(settled(several), "custom/mokly.config.json");
  const pressed = pickConfigPath(edited, emails);
  const second = chooseConfigRepository(pressed, "second");
  assert.equal(configPathValue(settleConfigPaths(second, "second", [ui])), ui);
});

test("an empty result keeps the default, also after another repository's fill", () => {
  const empty = {
    value: "mokly.config.json",
    found: [],
    selected: undefined,
    reading: false,
  };
  assert.deepEqual(seen(settled([])), empty);
  assert.deepEqual(seen(settled([], "second", settled(several))), empty);
});

test("a result for a repository the reader has left changes nothing", () => {
  const first = chooseConfigRepository(initialConfigPath(), "first");
  const second = chooseConfigRepository(first, "second");
  const stale = settleConfigPaths(second, "first", several);
  assert.deepEqual(seen(stale), {
    value: "mokly.config.json",
    found: [],
    selected: undefined,
    reading: true,
  });
  assert.equal(configPathValue(settleConfigPaths(stale, "second", [ui])), ui);
});

test("a second result for the same repository does not fill the field again", () => {
  const pressed = pickConfigPath(settled(several), ui);
  assert.deepEqual(seen(settleConfigPaths(pressed, "first", [web])), {
    value: ui,
    found: [web, emails, ui],
    selected: ui,
    reading: false,
  });
});

test("choosing the same repository again keeps the field and its row", () => {
  const filled = settled(several);
  assert.equal(chooseConfigRepository(filled, "first"), filled);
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

test("a failed read keeps the default, offers nothing and ends the wait", () => {
  const failed = detectedConfigPaths({
    status: "error",
    error: unexpectedError(),
  });
  assert.deepEqual(seen(settled(failed ?? ["unsettled"])), {
    value: "mokly.config.json",
    found: [],
    selected: undefined,
    reading: false,
  });
});
