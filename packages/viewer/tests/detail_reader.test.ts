import assert from "node:assert/strict";
import { test } from "node:test";

import type { EntryDetail, UsageRow } from "@mokly/model";

import { DetailPositionError } from "../src/catalogue/detail_positions.js";
import {
  decodeEntryDetail,
  readEntryDetail,
} from "../src/catalogue/detail_reader.js";
import { MoklyVersionError } from "../src/catalogue/version_error.js";

import {
  decodedRecordsFixture,
  detailRecordsFixture,
  rawDetailFixtures,
} from "./catalogue_reader_fixture.js";
import {
  entryInstanceKey,
  expectedPropsKey,
  ownedInstanceKey,
} from "./expected_keys.js";

const HASH = "b".repeat(64);
const RETIRED =
  "9222f823b4a0d8a23e201436f42c7d624b675f318bc496b635d18fb9f5a4806e";

type Raw = Record<string, unknown>;

function current(path: string): Raw {
  return rawDetailFixtures().current[path] as unknown as Raw;
}

function removed(): Raw {
  return rawDetailFixtures().removed[RETIRED] as unknown as Raw;
}

function firstMember(detail: Raw): Raw {
  return (detail.entries as Raw[])[0]!;
}

function views(detail: Raw): Raw[] {
  return firstMember(detail).views as Raw[];
}

test("every detail fixture reads back unchanged", () => {
  const fixtures = rawDetailFixtures();
  for (const detail of [
    ...Object.values(fixtures.current),
    ...Object.values(fixtures.removed),
  ]) {
    const copy = readEntryDetail(detail);
    assert.deepEqual(copy, detail);
    assert.notStrictEqual(copy, detail);
    assert.notStrictEqual(copy.identity, detail.identity);
    assert.notStrictEqual(copy.entries, detail.entries);
    assert.notStrictEqual(copy.entries[0]!.views, detail.entries[0]!.views);
  }
});

test("the detail version gate runs before any other field is read", () => {
  for (const value of [
    undefined,
    null,
    [],
    { schemaVersion: 1 },
    { schemaVersion: 2 },
    { schemaVersion: 3 },
    { schemaVersion: 4 },
    { schemaVersion: 5 },
    { schemaVersion: 7 },
    { schemaVersion: 0, entry: "not an entry" },
    { ...current("guide"), schemaVersion: "1" },
    { ...current("guide"), schemaVersion: 3 },
    { ...current("components/action"), schemaVersion: 3 },
  ])
    assert.throws(
      () => readEntryDetail(value),
      (error) =>
        error instanceof MoklyVersionError &&
        error.boundary === "detail" &&
        error.supported === 6,
    );
});

test("version 6 permits a current variant without workspace lists", () => {
  const family = readEntryDetail(current("components/action"));
  const variant = decodeEntryDetail(family).find(
    ({ entry }) => entry.path === "components/action/default",
  )!;
  assert.equal(variant.workspace!.usedBy, undefined);
  assert.equal(variant.workspace!.affected, undefined);
  assert.ok(variant.workspace);
});

test("a removed detail copy keeps an omitted workspace", () => {
  const withoutWorkspace = removed();
  delete firstMember(withoutWorkspace).workspace;
  assert.equal(
    decodeEntryDetail(readEntryDetail(withoutWorkspace))[0]!.workspace,
    undefined,
  );
});

test("detail copies accept additive generation and deployment fields", () => {
  const withGeneration = current("product/browse/home");
  withGeneration.generation = HASH;
  assert.doesNotThrow(() => readEntryDetail(withGeneration));
  const removedDeployment = removed();
  removedDeployment.deploymentId = HASH;
  assert.doesNotThrow(() => readEntryDetail(removedDeployment));
});

test("the decoder projects only the pending usage status", () => {
  const pending = current("product/browse/home");
  views(pending)[0]!.usage = { status: "pending", ranges: [0] };
  const home = decodeEntryDetail(readEntryDetail(pending))[0]!;
  assert.deepEqual(home.views[0]!.usage, {
    status: "pending",
  });
});

test("the decoder keeps view evidence records and owners", () => {
  const detail = current("components/action");
  const evidence = {
    rules: [
      {
        stylesheet: "styles/action.css",
        selector: ".action",
        status: "matched",
        owner: { kind: "component", path: "components/action" },
      },
    ],
    resources: [{ path: "assets/icon.svg", owner: { kind: "entry" } }],
  };
  views(detail)[0]!.resourceEvidence = evidence;
  const action = decodeEntryDetail(readEntryDetail(detail))[0]!;
  assert.deepEqual(action.views[0]!.resourceEvidence, evidence);
});

test("a detail copy keeps workspace rows", () => {
  const row: UsageRow = {
    entryPath: "product/browse/home",
    entryKind: "screen",
    title: "Home",
    viewport: "mobile",
    colorScheme: "light",
    instanceKey: HASH,
    direct: true,
    removed: false,
    comparisonEligible: true,
    instances: 2,
    views: 4,
  };
  const detail = current("components/action");
  detail.usedBy = [row];
  assert.deepEqual(
    decodeEntryDetail(readEntryDetail(detail))[0]!.workspace?.usedBy,
    [row],
  );
});

test("the decoder keeps the view state and base address", () => {
  const home = decodeEntryDetail(
    readEntryDetail(current("product/browse/home")),
  )[0]!;
  assert.deepEqual(
    { state: home.views[0]?.state, basePath: home.before?.path },
    { state: "changed", basePath: "product/browse/home" },
  );
});

test("the shared record fixture decodes into every field of its expected records", () => {
  const decoded = decodeEntryDetail(detailRecordsFixture("family"));
  assert.deepStrictEqual(
    {
      entries: decoded.map(({ entry, views }) => ({
        path: entry.path,
        views: views.map(({ viewport, colorScheme, usage }) => ({
          viewport,
          colorScheme,
          usage,
        })),
      })),
    },
    decodedRecordsFixture(),
  );
});

test("a record position that names no record or a cycle throws a position error that names it", () => {
  const family = detailRecordsFixture("family");
  const withSlots = (slots: readonly unknown[]) =>
    readEntryDetail({ ...family, records: { ...family.records, slots } });
  const slots = family.records.slots;
  const textSlotOwner = withSlots(
    slots.map((slot, at) =>
      at === 0 ? { ...slot, owner: { kind: "instance", instance: "0" } } : slot,
    ),
  );
  // The cycles use a slot's source and owner, which its key does not read.
  const sourceSlotCycle = withSlots(
    slots.map((slot, at) => (at === 0 ? { ...slot, sourceSlot: 0 } : slot)),
  );
  const slotOwnerCycle = withSlots(
    slots.map((slot, at) =>
      at === 1 ? { ...slot, owner: { kind: "instance", instance: 2 } } : slot,
    ),
  );
  for (const [name, file, message] of [
    [
      "outside-table",
      detailRecordsFixture("outside-table"),
      "Missing detail record at position 2",
    ],
    ["text slot owner", textSlotOwner, 'Missing detail record at position "0"'],
    [
      "cycle",
      detailRecordsFixture("cycle"),
      "Detail records name each other in a cycle: instance 0, instance 2, slot 1, instance 0",
    ],
    [
      "source slot cycle",
      sourceSlotCycle,
      "Detail records name each other in a cycle: slot 0, slot 0",
    ],
    [
      "slot owner cycle",
      slotOwnerCycle,
      "Detail records name each other in a cycle: slot 1, instance 2, slot 1",
    ],
  ] as const)
    assert.throws(
      () => decodeEntryDetail(file),
      (error) => {
        assert.ok(error instanceof DetailPositionError, name);
        assert.equal(error.message, message);
        return true;
      },
      name,
    );
});

test("a valid owner chain of 50,000 instance records decodes", () => {
  const count = 50_000;
  // The table lists the deepest record first, so its key needs every other key.
  const instances = Array.from({ length: count }, (_, at) => ({
    id: `link-${at}`,
    componentId: "components/link",
    owner:
      at + 1 < count
        ? { kind: "instance", instance: at + 1 }
        : { kind: "entry" },
    props: {},
  }));
  const file = current("product/browse/home");
  file.records = { instances, slots: [], ranges: [] };
  views(file)[0]!.usage = {
    status: "ready",
    instances: instances.map((_, at) => at),
    slots: [],
    ranges: [],
  };

  let decoded: EntryDetail[] = [];
  assert.doesNotThrow(() => {
    decoded = decodeEntryDetail(readEntryDetail(file));
  });

  let owner = entryInstanceKey(`link-${count - 1}`);
  for (let at = count - 2; at > 0; at--)
    owner = ownedInstanceKey(owner, `link-${at}`);
  const usage = decoded[0]?.views[0]?.usage;
  assert.ok(usage?.status === "ready");
  assert.equal(usage.instances.length, count);
  assert.deepStrictEqual(
    usage.instances.find(({ id }) => id === "link-0"),
    {
      key: ownedInstanceKey(owner, "link-0"),
      id: "link-0",
      componentId: "components/link",
      owner: { kind: "instance", instanceKey: owner },
      order: 0,
      props: {},
      propsKey: expectedPropsKey([]),
    },
  );
});
