import assert from "node:assert/strict";
import { test } from "node:test";

import { unexpectedError } from "../../../api/errors";
import type { ConfigPaths } from "../../../api/types";
import type { Resource } from "../../../data/use-resource";
import {
  chooseConfigRepository,
  detectedConfigPaths,
  editConfigPath,
  initialConfigPath,
  offeredConfigPaths,
  pickConfigPath,
  settleConfigPaths,
} from "../../../screens/account/config-path";
import type { ConfigPathState } from "../../../screens/account/config-path";

const web = "apps/web/mokly.config.json";
const emails = "packages/emails/mokly.config.json";
const ui = "packages/ui/mokly.config.json";
const several = [web, emails, ui];

/** What the reader sees: the field's value and the offered paths. */
function seen(state: ConfigPathState): { value: string; offered: string[] } {
  return { value: state.value, offered: [...offeredConfigPaths(state)] };
}

/** The field with repository `id` chosen and its read settled with `paths`. */
function settled(
  paths: readonly string[],
  id = "first",
  from = initialConfigPath(),
): ConfigPathState {
  return settleConfigPaths(chooseConfigRepository(from, id), id, paths);
}

test("an untouched field holds the default and offers nothing", () => {
  assert.deepEqual(seen(initialConfigPath()), {
    value: "mokly.config.json",
    offered: [],
  });
});

test("a result fills an unedited field with its first path and offers the rest", () => {
  assert.deepEqual(seen(settled(several)), {
    value: web,
    offered: [emails, ui],
  });
});

test("one detected path fills the field and offers nothing", () => {
  assert.deepEqual(seen(settled([web])), { value: web, offered: [] });
});

test("a manual edit survives a later result, which offers every path", () => {
  const chosen = chooseConfigRepository(initialConfigPath(), "first");
  const edited = editConfigPath(chosen, "custom/mokly.config.json");
  assert.deepEqual(seen(settleConfigPaths(edited, "first", several)), {
    value: "custom/mokly.config.json",
    offered: [web, emails, ui],
  });
});

test("a repository change fills an unedited field again", () => {
  const second = chooseConfigRepository(settled(several), "second");
  assert.deepEqual(
    seen(second),
    { value: "mokly.config.json", offered: [] },
    "the path detected in the first repository is not kept for the second",
  );
  assert.deepEqual(seen(settleConfigPaths(second, "second", [ui])), {
    value: ui,
    offered: [],
  });
});

test("a repository change keeps an edited field, and its result does not fill it", () => {
  const edited = editConfigPath(settled(several), "custom/mokly.config.json");
  const second = chooseConfigRepository(edited, "second");
  assert.deepEqual(seen(settleConfigPaths(second, "second", [ui])), {
    value: "custom/mokly.config.json",
    offered: [],
  });
});

test("pressing an offered path is a fill, so the next repository fills again", () => {
  const pressed = pickConfigPath(settled(several), ui);
  assert.deepEqual(seen(pressed), { value: ui, offered: [web, emails] });
  const second = chooseConfigRepository(pressed, "second");
  assert.deepEqual(seen(settleConfigPaths(second, "second", [emails])), {
    value: emails,
    offered: [],
  });
});

test("pressing an offered path after an edit lets the next repository fill", () => {
  const edited = editConfigPath(settled(several), "custom/mokly.config.json");
  const pressed = pickConfigPath(edited, emails);
  const second = chooseConfigRepository(pressed, "second");
  assert.equal(settleConfigPaths(second, "second", [ui]).value, ui);
});

test("an empty result keeps the default, also after another repository's fill", () => {
  assert.deepEqual(seen(settled([])), {
    value: "mokly.config.json",
    offered: [],
  });
  assert.deepEqual(seen(settled([], "second", settled(several))), {
    value: "mokly.config.json",
    offered: [],
  });
});

test("a result for a repository the reader has left changes nothing", () => {
  const first = chooseConfigRepository(initialConfigPath(), "first");
  const second = chooseConfigRepository(first, "second");
  const stale = settleConfigPaths(second, "first", several);
  assert.deepEqual(seen(stale), { value: "mokly.config.json", offered: [] });
  assert.deepEqual(seen(settleConfigPaths(stale, "second", [ui])), {
    value: ui,
    offered: [],
  });
});

test("a second result for the same repository does not fill the field again", () => {
  const pressed = pickConfigPath(settled(several), ui);
  assert.deepEqual(seen(settleConfigPaths(pressed, "first", several)), {
    value: ui,
    offered: [web, emails],
  });
});

test("choosing the same repository again keeps the field and its offer", () => {
  const filled = settled(several);
  assert.deepEqual(seen(chooseConfigRepository(filled, "first")), {
    value: web,
    offered: [emails, ui],
  });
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

test("a failed read keeps the default and shows no offer", () => {
  const failed = detectedConfigPaths({
    status: "error",
    error: unexpectedError(),
  });
  assert.deepEqual(seen(settled(failed ?? ["unsettled"])), {
    value: "mokly.config.json",
    offered: [],
  });
});
