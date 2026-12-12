import assert from "node:assert/strict";
import { test } from "node:test";

import {
  chooseConfigRepository,
  configPathMode,
  configPathValue,
  editConfigPath,
  initialConfigPath,
  selectedConfigPath,
  settleConfigPaths,
} from "../../../screens/account/config-path";
import {
  forgetSetupDraft,
  keepSetupDraft,
  readSetupDraft,
} from "../../../screens/account/setup-draft";
import type {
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

/** One form's draft for one account in one workspace. */
function draftOf(
  form: SetupForm,
  userId: string,
  workspaceId: string,
): SetupDraftKey {
  return { form, userId, workspaceId };
}

test("each setup form keeps its own answers for each account in each workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    keepSetupDraft(draftOf("repository", ada, acme), {
      repository: "01994f10-0000-7000-8000-0000000001aa",
      configPath: "site/mokly.config.json",
      configPathMode: "picked",
      slug: "marketing",
      visibility: "private",
    });
    keepSetupDraft(draftOf("cli", ada, acme), {
      repository: "gitlab.com/acme/site",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    keepSetupDraft(draftOf("repository", ada, globex), {
      repository: "01994f10-0000-7000-8000-0000000001bb",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    // A later keep replaces the form's answers rather than adding to them.
    keepSetupDraft(draftOf("cli", ada, acme), {
      repository: "gitlab.com/acme/docs",
      configPath: "docs/mokly.config.json",
      configPathMode: "manual",
      visibility: "private",
    });

    assert.deepEqual(readSetupDraft(draftOf("repository", ada, acme)), {
      repository: "01994f10-0000-7000-8000-0000000001aa",
      configPath: "site/mokly.config.json",
      configPathMode: "picked",
      slug: "marketing",
      visibility: "private",
    });
    assert.deepEqual(readSetupDraft(draftOf("cli", ada, acme)), {
      repository: "gitlab.com/acme/docs",
      configPath: "docs/mokly.config.json",
      configPathMode: "manual",
      visibility: "private",
    });
    assert.deepEqual(readSetupDraft(draftOf("repository", ada, globex)), {
      repository: "01994f10-0000-7000-8000-0000000001bb",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    assert.equal(readSetupDraft(draftOf("cli", ada, globex)), undefined);
    // Another account that signs in to the same tab opens none of them.
    assert.equal(readSetupDraft(draftOf("repository", grace, acme)), undefined);
    assert.equal(readSetupDraft(draftOf("cli", grace, acme)), undefined);
  });
});

test("creating the project forgets only that form's answers for that account in that workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const answers = {
      repository: "acme/site",
      configPath: "mokly.config.json",
      visibility: "public",
    } as const;
    keepSetupDraft(draftOf("repository", ada, acme), answers);
    keepSetupDraft(draftOf("cli", ada, acme), answers);
    keepSetupDraft(draftOf("repository", ada, globex), answers);
    keepSetupDraft(draftOf("repository", grace, acme), answers);

    forgetSetupDraft(draftOf("repository", ada, acme));

    assert.equal(readSetupDraft(draftOf("repository", ada, acme)), undefined);
    assert.deepEqual(readSetupDraft(draftOf("cli", ada, acme)), answers);
    assert.deepEqual(
      readSetupDraft(draftOf("repository", ada, globex)),
      answers,
    );
    assert.deepEqual(
      readSetupDraft(draftOf("repository", grace, acme)),
      answers,
    );
  });
});

/**
 * Write one raw value under the form's own key, found through the module that
 * writes it, and read it back as the form would.
 */
function readStored(stored: string): StoredSetupDraft | undefined {
  const sessionStorage = memoryStorage();
  let read: StoredSetupDraft | undefined;
  withWindow({ sessionStorage }, () => {
    keepSetupDraft(draftOf("cli", ada, acme), {
      repository: "acme/site",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    const key = sessionStorage.key(0) ?? "";
    sessionStorage.setItem(key, stored);
    read = readSetupDraft(draftOf("cli", ada, acme));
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
  const key = draftOf("cli", ada, acme);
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
      assert.doesNotThrow(() => keepSetupDraft(key, answers));
      assert.equal(readSetupDraft(key), undefined);
      assert.doesNotThrow(() => forgetSetupDraft(key));
    });
  }
});

test("a saved pick survives the read in its own repository and resets on a new choice", () => {
  const restored = initialConfigPath("first", {
    configPath: ui,
    configPathMode: "picked",
  });
  const first = settleConfigPaths(restored, "first", [web, emails, ui]);
  assert.equal(selectedConfigPath(first), ui);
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
