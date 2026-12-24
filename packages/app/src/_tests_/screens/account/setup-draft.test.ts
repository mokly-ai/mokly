import assert from "node:assert/strict";
import { test } from "node:test";

import {
  chooseConfigRepository,
  configPathChoice,
  configPathMode,
  configPathValue,
  editConfigPath,
  initialConfigPath,
  settleConfigPaths,
} from "../../../screens/account/config-path";
import {
  forgetSetupDraft,
  keepSetupDraft,
  readSetupDraft,
} from "../../../screens/account/setup-draft";
import type {
  SetupDraft,
  SetupDraftKey,
  SetupForm,
  StoredSetupDraft,
} from "../../../screens/account/setup-draft";
import { memoryStorage, withWindow } from "../../page-window";

const acme = "01994f10-0000-7000-8000-000000000101";
const globex = "01994f10-0000-7000-8000-000000000102";
const ada = "01994f10-0000-7000-8000-000000000201";
const grace = "01994f10-0000-7000-8000-000000000202";

const web = "apps/web/mokly.config.json";
const emails = "packages/emails/mokly.config.json";
const ui = "packages/ui/mokly.config.json";

/** One form's draft in one workspace. */
function draftOf(form: SetupForm, workspaceId: string): SetupDraftKey {
  return { form, workspaceId };
}

test("each setup form keeps its own answers for each account in each workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    keepSetupDraft(ada, draftOf("repository", acme), {
      repository: "01994f10-0000-7000-8000-0000000001aa",
      configPath: "site/mokly.config.json",
      configPathMode: "picked",
      slug: "marketing",
      visibility: "private",
    });
    keepSetupDraft(ada, draftOf("cli", acme), {
      repository: "gitlab.com/acme/site",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    keepSetupDraft(ada, draftOf("repository", globex), {
      repository: "01994f10-0000-7000-8000-0000000001bb",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    // A later keep replaces the form's answers rather than adding to them.
    keepSetupDraft(ada, draftOf("cli", acme), {
      repository: "gitlab.com/acme/docs",
      configPath: "docs/mokly.config.json",
      configPathMode: "manual",
      visibility: "private",
    });

    assert.deepEqual(readSetupDraft(ada, draftOf("repository", acme)), {
      repository: "01994f10-0000-7000-8000-0000000001aa",
      configPath: "site/mokly.config.json",
      configPathMode: "picked",
      slug: "marketing",
      visibility: "private",
    });
    assert.deepEqual(readSetupDraft(ada, draftOf("cli", acme)), {
      repository: "gitlab.com/acme/docs",
      configPath: "docs/mokly.config.json",
      configPathMode: "manual",
      visibility: "private",
    });
    assert.deepEqual(readSetupDraft(ada, draftOf("repository", globex)), {
      repository: "01994f10-0000-7000-8000-0000000001bb",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    assert.equal(readSetupDraft(ada, draftOf("cli", globex)), undefined);
    // Another account that signs in to the same tab opens none of them.
    assert.equal(readSetupDraft(grace, draftOf("repository", acme)), undefined);
    assert.equal(readSetupDraft(grace, draftOf("cli", acme)), undefined);
  });
});

test("creating the project forgets only that form's answers for that account in that workspace", () => {
  const answers = {
    repository: "acme/site",
    configPath: "mokly.config.json",
    visibility: "public",
  } as const;
  /** Keep four drafts, then forget Ada's of the repository step in Acme. */
  const forgetOne = () => {
    keepSetupDraft(ada, draftOf("repository", acme), answers);
    keepSetupDraft(ada, draftOf("cli", acme), answers);
    keepSetupDraft(ada, draftOf("repository", globex), answers);
    keepSetupDraft(grace, draftOf("repository", acme), answers);
    forgetSetupDraft(ada, draftOf("repository", acme), answers);
  };

  withWindow({ sessionStorage: memoryStorage() }, () => {
    forgetOne();
    assert.equal(readSetupDraft(ada, draftOf("repository", acme)), undefined);
    assert.deepEqual(readSetupDraft(ada, draftOf("cli", acme)), answers);
    assert.deepEqual(
      readSetupDraft(ada, draftOf("repository", globex)),
      answers,
    );
  });
  // A draft carries no lapse time, so a read of one account's draft keeps
  // another account's draft of the same form.
  withWindow({ sessionStorage: memoryStorage() }, () => {
    forgetOne();
    assert.deepEqual(readSetupDraft(ada, draftOf("cli", acme)), answers);
    assert.deepEqual(
      readSetupDraft(grace, draftOf("repository", acme)),
      answers,
    );
  });
});

/** What the tab still holds after the create of `sent` is answered. */
function heldAfterCreate(
  sent: SetupDraft,
  now: SetupDraft,
): StoredSetupDraft | undefined {
  const key = draftOf("repository", acme);
  let held: StoredSetupDraft | undefined;
  withWindow({ sessionStorage: memoryStorage() }, () => {
    keepSetupDraft(ada, key, now);
    forgetSetupDraft(ada, key, sent);
    held = readSetupDraft(ada, key);
  });
  return held;
}

test("a create keeps each answer that the reader changed after it was sent", () => {
  const sent: SetupDraft = {
    repository: "first",
    configPath: web,
    configPathMode: "picked",
    slug: "web",
    visibility: "private",
  };
  const changes: Partial<SetupDraft>[] = [
    { repository: "second" },
    { configPath: ui },
    { configPath: ui, configPathMode: "manual" },
    { slug: "site" },
    { slug: undefined },
    { visibility: "public" },
  ];
  for (const change of changes) {
    const { slug, ...rest } = { ...sent, ...change };
    const now = slug === undefined ? rest : { ...rest, slug };
    assert.deepEqual(heldAfterCreate(sent, now), now, JSON.stringify(change));
  }
});

test("a create forgets its answers when only the form's own hold on the path changed", () => {
  const sent: SetupDraft = {
    repository: "first",
    configPath: web,
    configPathMode: "automatic",
    visibility: "public",
  };
  // The form that opened again reads the repository's paths.
  const detecting: SetupDraft = { ...sent, configPath: "mokly.config.json" };
  assert.equal(heldAfterCreate(sent, detecting), undefined);
  // The read no longer finds the picked path, which moves to Custom path.
  const picked: SetupDraft = { ...sent, configPathMode: "picked" };
  const custom: SetupDraft = { ...sent, configPathMode: "manual" };
  assert.equal(heldAfterCreate(picked, custom), undefined);
});

/**
 * Write one raw value under the form's own key, found through the module that
 * writes it, and read it back as the form would.
 */
function readStored(stored: string): StoredSetupDraft | undefined {
  const sessionStorage = memoryStorage();
  let read: StoredSetupDraft | undefined;
  withWindow({ sessionStorage }, () => {
    keepSetupDraft(ada, draftOf("cli", acme), {
      repository: "acme/site",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    const key = sessionStorage.key(0) ?? "";
    sessionStorage.setItem(key, stored);
    read = readSetupDraft(ada, draftOf("cli", acme));
  });
  return read;
}

test("a stored draft of another shape restores nothing", () => {
  const malformed = [
    "{not json",
    "null",
    "[]",
    '"acme/site"',
    '{"configPath":"mokly.config.json"}',
    '{"repository":42,"configPath":"mokly.config.json"}',
    '{"repository":"acme/site","configPath":null}',
    '{"repository":"acme/site","configPath":"mokly.config.json","slug":7}',
    '{"repository":"acme/site","configPath":"mokly.config.json","visibility":"secret"}',
  ];
  for (const stored of malformed) {
    assert.equal(readStored(stored), undefined, stored);
  }
});

test("a stored draft that names no visibility still restores its other answers", () => {
  assert.deepEqual(
    readStored(
      '{"repository":"acme/site","configPath":"site/mokly.config.json","slug":"site"}',
    ),
    {
      repository: "acme/site",
      configPath: "site/mokly.config.json",
      slug: "site",
    },
  );
});

test("storage the browser refuses keeps no draft and throws nothing", () => {
  const key = draftOf("cli", acme);
  const answers = {
    repository: "acme/site",
    configPath: "mokly.config.json",
    visibility: "public",
  } as const;
  const blocked = {
    get sessionStorage(): Storage {
      throw new Error("storage blocked");
    },
  };
  for (const page of [
    { sessionStorage: memoryStorage(true) },
    blocked,
    undefined,
  ]) {
    withWindow(page, () => {
      assert.doesNotThrow(() => keepSetupDraft(ada, key, answers));
      assert.equal(readSetupDraft(ada, key), undefined);
      assert.doesNotThrow(() => forgetSetupDraft(ada, key, undefined));
    });
  }
});

test("a saved pick survives the read in its own repository and resets on a new choice", () => {
  const restored = initialConfigPath("first", {
    configPath: ui,
    configPathMode: "picked",
  });
  const first = settleConfigPaths(restored, "first", [web, emails, ui]);
  assert.equal(configPathChoice(first), ui);
  const second = chooseConfigRepository(first, "second");
  assert.equal(
    configPathValue(settleConfigPaths(second, "second", [emails])),
    emails,
  );
});

test("an older untouched draft still accepts the detected config path", () => {
  const restored = initialConfigPath("", { configPath: "mokly.config.json" });
  const chosen = chooseConfigRepository(restored, "first");
  assert.equal(configPathValue(settleConfigPaths(chosen, "first", [web])), web);
});

test("a draft restores an explicitly typed default or an older custom path", () => {
  const typed = editConfigPath(initialConfigPath(), "mokly.config.json");
  const restored = initialConfigPath("first", {
    configPath: configPathValue(typed),
    configPathMode: configPathMode(typed),
  });
  assert.equal(
    configPathValue(settleConfigPaths(restored, "first", [web])),
    "mokly.config.json",
  );

  const legacy = initialConfigPath("first", { configPath: emails });
  assert.equal(
    configPathValue(settleConfigPaths(legacy, "first", [web])),
    emails,
  );
});
