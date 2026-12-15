import assert from "node:assert/strict";
import { test } from "node:test";

import {
  accountOwner,
  readTabRecord,
  removeTabRecord,
  writeTabRecord,
} from "../../navigation/tab-storage";
import type { RecordOwner } from "../../navigation/tab-storage";
import { memoryStorage, withWindow } from "../page-window";

const ada = accountOwner("01994f10-0000-7000-8000-000000000201");
const grace = accountOwner("01994f10-0000-7000-8000-000000000202");
const tab: RecordOwner = { kind: "tab" };

/** When the records are kept, in milliseconds since the epoch. */
const kept = Date.parse("2026-12-13T10:00:00Z");

/** An hour, the life of the records that lapse. */
const hour = 60 * 60 * 1000;

test("a record answers only the account that keeps it, and another account's read removes it when it lapses", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    const record = { page: "/acme/site", expiresAt: kept + hour };
    writeTabRecord(ada, "billing-opening", record);
    assert.deepEqual(readTabRecord(ada, "billing-opening", kept), record);
    // Reading keeps it.
    assert.deepEqual(readTabRecord(ada, "billing-opening", kept), record);

    assert.equal(readTabRecord(grace, "billing-opening", kept), undefined);
    // Grace's read removed Ada's record, so the tab keeps none of it.
    assert.equal(sessionStorage.length, 0);
    assert.equal(readTabRecord(ada, "billing-opening", kept), undefined);
  });
});

test("the records of two accounts never replace each other, and a read keeps only the reader's", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    const acmeRecord = { workspaceSlug: "acme", expiresAt: kept + hour };
    writeTabRecord(ada, "billing-checkout", acmeRecord);
    writeTabRecord(grace, "billing-checkout", {
      workspaceSlug: "globex",
      expiresAt: kept + hour,
    });
    assert.equal(sessionStorage.length, 2);

    assert.deepEqual(readTabRecord(ada, "billing-checkout", kept), acmeRecord);
    assert.equal(sessionStorage.length, 1);
    assert.equal(readTabRecord(grace, "billing-checkout", kept), undefined);
  });
});

test("a read removes only the records of its own name, also where another name starts with it", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    const expiresAt = kept + hour;
    writeTabRecord(grace, "billing-return:w1", { page: "/one", expiresAt });
    writeTabRecord(grace, "billing-return:w12", { page: "/two", expiresAt });
    writeTabRecord(grace, "billing-opening", {
      page: "/globex/web",
      expiresAt,
    });

    assert.equal(readTabRecord(ada, "billing-return:w1", kept), undefined);
    assert.equal(readTabRecord(grace, "billing-return:w1", kept), undefined);
    assert.deepEqual(readTabRecord(grace, "billing-return:w12", kept), {
      page: "/two",
      expiresAt,
    });
    assert.deepEqual(readTabRecord(grace, "billing-opening", kept), {
      page: "/globex/web",
      expiresAt,
    });
  });
});

test("a tab record serves whoever reads the tab, whichever accounts use it", () => {
  withWindow({ sessionStorage: memoryStorage() }, () => {
    writeTabRecord(tab, "notice", { seen: true });
    writeTabRecord(ada, "billing-opening", { page: "/acme/site" });
    assert.equal(readTabRecord(grace, "billing-opening", kept), undefined);
    writeTabRecord(grace, "billing-opening", { page: "/globex/web" });
    assert.deepEqual(readTabRecord(grace, "billing-opening", kept), {
      page: "/globex/web",
    });

    assert.deepEqual(readTabRecord(tab, "notice", kept), { seen: true });
    removeTabRecord(tab, "notice");
    assert.equal(readTabRecord(tab, "notice", kept), undefined);
  });
});

test("a record that lapsed is removed when read, and one with no lapse time stays", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    const opening = { page: "/acme/site", expiresAt: kept + hour };
    writeTabRecord(ada, "billing-opening", opening);
    writeTabRecord(ada, "setup-draft:cli:w1", { repository: "acme/site" });

    assert.deepEqual(
      readTabRecord(ada, "billing-opening", kept + hour - 1),
      opening,
    );
    assert.equal(readTabRecord(ada, "billing-opening", kept + hour), undefined);
    // The lapsed record is gone, so no earlier time reads it again.
    assert.equal(
      readTabRecord(ada, "billing-opening", kept + hour - 1),
      undefined,
    );
    assert.equal(sessionStorage.length, 1);

    assert.deepEqual(
      readTabRecord(ada, "setup-draft:cli:w1", kept + 9 * hour),
      {
        repository: "acme/site",
      },
    );
  });
});

test("a stored text that is not JSON reads as nothing, and storage the browser refuses keeps nothing and throws nothing", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    // The record's own key, found through the module that writes it.
    writeTabRecord(ada, "billing-opening", { page: "/acme/site" });
    sessionStorage.setItem(sessionStorage.key(0) ?? "", "{not json");
    assert.equal(readTabRecord(ada, "billing-opening", kept), undefined);
  });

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
      assert.doesNotThrow(() =>
        writeTabRecord(ada, "billing-opening", { page: "/acme/site" }),
      );
      assert.equal(readTabRecord(ada, "billing-opening", kept), undefined);
      assert.doesNotThrow(() => removeTabRecord(ada, "billing-opening"));
    });
  }
});

test("another account's read keeps a record that carries no lapse time", () => {
  const sessionStorage = memoryStorage();
  withWindow({ sessionStorage }, () => {
    writeTabRecord(ada, "setup-draft:cli:w1", { repository: "acme/site" });
    assert.equal(readTabRecord(grace, "setup-draft:cli:w1", kept), undefined);
    assert.equal(sessionStorage.length, 1);
    assert.deepEqual(readTabRecord(ada, "setup-draft:cli:w1", kept), {
      repository: "acme/site",
    });
  });
});
