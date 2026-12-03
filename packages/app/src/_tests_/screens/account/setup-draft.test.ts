import assert from "node:assert/strict";
import { test } from "node:test";

import {
  forgetSetupDraft,
  keepSetupDraft,
  readSetupDraft,
} from "../../../screens/account/setup-draft";
import { memoryStorage, withWindow } from "../../page-window";

const acme = "01994f10-0000-7000-8000-000000000101";
const globex = "01994f10-0000-7000-8000-000000000102";

test("each setup form keeps its own answers for each workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    keepSetupDraft("repository", acme, {
      repository: "01994f10-0000-7000-8000-0000000001aa",
      configPath: "site/mokly.config.json",
      slug: "marketing",
      visibility: "private",
    });
    keepSetupDraft("cli", acme, {
      repository: "gitlab.com/acme/site",
      configPath: "mokly.config.json",
    });
    keepSetupDraft("repository", globex, {
      repository: "01994f10-0000-7000-8000-0000000001bb",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    // A later keep replaces the form's answers rather than adding to them.
    keepSetupDraft("cli", acme, {
      repository: "gitlab.com/acme/docs",
      configPath: "docs/mokly.config.json",
    });

    assert.deepEqual(readSetupDraft("repository", acme), {
      repository: "01994f10-0000-7000-8000-0000000001aa",
      configPath: "site/mokly.config.json",
      slug: "marketing",
      visibility: "private",
    });
    assert.deepEqual(readSetupDraft("cli", acme), {
      repository: "gitlab.com/acme/docs",
      configPath: "docs/mokly.config.json",
    });
    assert.deepEqual(readSetupDraft("repository", globex), {
      repository: "01994f10-0000-7000-8000-0000000001bb",
      configPath: "mokly.config.json",
      visibility: "public",
    });
    assert.equal(readSetupDraft("cli", globex), undefined);
  });
});

test("creating the project forgets only that form's answers in that workspace", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    const answers = {
      repository: "acme/site",
      configPath: "mokly.config.json",
    };
    keepSetupDraft("repository", acme, answers);
    keepSetupDraft("cli", acme, answers);
    keepSetupDraft("repository", globex, answers);

    forgetSetupDraft("repository", acme);

    assert.equal(readSetupDraft("repository", acme), undefined);
    assert.deepEqual(readSetupDraft("cli", acme), answers);
    assert.deepEqual(readSetupDraft("repository", globex), answers);
  });
});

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
    const sessionStorage = memoryStorage();
    withWindow({ sessionStorage }, () => {
      // The form's own key, found through the module that writes it.
      keepSetupDraft("cli", acme, {
        repository: "acme/site",
        configPath: "mokly.config.json",
      });
      const key = sessionStorage.key(0) ?? "";
      sessionStorage.setItem(key, stored);
      assert.equal(readSetupDraft("cli", acme), undefined, stored);
    });
  }
});

test("storage the browser refuses keeps no draft and throws nothing", () => {
  const answers = { repository: "acme/site", configPath: "mokly.config.json" };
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
      assert.doesNotThrow(() => keepSetupDraft("cli", acme, answers));
      assert.equal(readSetupDraft("cli", acme), undefined);
      assert.doesNotThrow(() => forgetSetupDraft("cli", acme));
    });
  }
});
