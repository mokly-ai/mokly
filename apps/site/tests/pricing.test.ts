import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  PRICING_GROUPS,
  publishedGroups,
  type AheadMark,
  type PricingValue,
} from "../src/components/pricing/compare-rows.js";
import {
  AGENT_POOLS,
  CURRENCY,
  SEAT_PRICES_CENTS,
  TEAM_SEATS,
  TRIAL_DAYS,
} from "../src/components/pricing/plan-facts.js";
import { repositoryPath } from "../src/workspace.js";

/** The verified plan catalogue: the `CATALOGUE` constant of the Rust domain. */
async function catalogueSource(): Promise<string> {
  const source = await readFile(
    repositoryPath("crates/mkc-domain/src/billing.rs"),
    "utf8",
  );
  const start = source.indexOf("pub const CATALOGUE: Catalogue");
  assert.ok(start >= 0, "mkc_domain::billing declares CATALOGUE");
  return source.slice(start, source.indexOf("\n};", start));
}

/** A Rust integer literal, such as `2_000`, as a number. */
function integer(literal: string | undefined, label: string): number {
  assert.ok(literal, `CATALOGUE declares ${label}`);
  return Number(literal.replaceAll("_", ""));
}

/** The `agent_pools` field of `CATALOGUE`: the amounts of each plan's pool. */
function agentPools(catalogue: string): string {
  const start = catalogue.indexOf("agent_pools: AgentPools {");
  assert.ok(start >= 0, "CATALOGUE declares the agent pools");
  return catalogue.slice(start, catalogue.indexOf("}", start));
}

test("the pricing page states the seat prices, trial and currency of the verified plan catalogue", async () => {
  const catalogue = await catalogueSource();
  const cents = (kind: string) =>
    integer(
      new RegExp(
        `kind: SeatKind::${kind},\\s*unit_amount_cents: ([\\d_]+)`,
      ).exec(catalogue)?.[1],
      `the ${kind} seat price`,
    );
  assert.deepEqual(SEAT_PRICES_CENTS, {
    collaborator: cents("Collaborator"),
    editor: cents("Editor"),
  });
  assert.equal(
    TRIAL_DAYS,
    integer(/trial_days: ([\d_]+)/.exec(catalogue)?.[1], "the trial length"),
  );
  assert.equal(CURRENCY, /currency: "([a-z]+)"/.exec(catalogue)?.[1]);
  // The page shows each seat's price in whole dollars, as the catalogue sets
  // it in cents.
  assert.deepEqual(
    TEAM_SEATS.map(({ amount, kind }) => [kind, amount]),
    [
      ["Editor", `$${cents("Editor") / 100}`],
      ["Collaborator", `$${cents("Collaborator") / 100}`],
    ],
  );
});

test("the pricing page states the agent pools of the verified plan catalogue", async () => {
  const pools = agentPools(await catalogueSource());
  const amount = (field: string) =>
    integer(
      new RegExp(`\\b${field}: ([\\d_]+)`).exec(pools)?.[1],
      `the agent pools' ${field}`,
    );
  assert.deepEqual(AGENT_POOLS, {
    freeMinutes: amount("free_minutes"),
    teamCreditsPerEditorCents: amount("team_credits_per_editor_cents"),
    teamMinutesPerEditor: amount("team_minutes_per_editor"),
    trialCreditCents: amount("trial_credit_cents"),
  });
  // The Agents group shows the minutes with a thousands separator, and the
  // credits in whole dollars, as the catalogue sets them in cents.
  const shown = (count: number) => count.toLocaleString("en-US");
  const agents = PRICING_GROUPS.find(({ title }) => title === "Agents");
  assert.ok(agents, "the comparison has an Agents group");
  assert.deepEqual(
    agents.rows
      .filter(({ label }) =>
        ["Session minutes", "Mokly credits"].includes(label),
      )
      .map(({ label, values }) => [label, values.free, values.team]),
    [
      [
        "Session minutes",
        `${shown(amount("free_minutes"))} a month`,
        `${shown(amount("team_minutes_per_editor"))} a month per Editor`,
      ],
      [
        "Mokly credits",
        `$${amount("trial_credit_cents") / 100} trial credit for each new account`,
        `$${amount("team_credits_per_editor_cents") / 100} a month per Editor`,
      ],
    ],
  );
});

/** The Free and Team cells of a comparison row, found by its label. */
function cloudCells(label: string): [PricingValue, PricingValue] {
  const row = PRICING_GROUPS.flatMap(({ rows }) => rows).find(
    (candidate) => candidate.label === label,
  );
  assert.ok(row, `the comparison has a ${label} row`);
  return [row.values.free, row.values.team];
}

test("the comparison limits Free to public projects in each cell of the private-project gate", () => {
  // Free refuses each write that a private project needs, so no Free cell
  // may offer a private project, an agent session included.
  assert.deepEqual(
    [
      "Private projects",
      "Publish to a private project",
      "Cloud builds",
      "Agent sessions",
    ].map((label) => [label, ...cloudCells(label)]),
    [
      ["Private projects", false, "Unlimited"],
      ["Publish to a private project", false, true],
      ["Cloud builds", "Public only", "Every project"],
      ["Agent sessions", "Public projects", "Every project"],
    ],
  );
});

test("the page leaves out each comparison group with an ahead mark", () => {
  const ahead: AheadMark = { features: ["agent sessions"], status: "ahead" };
  assert.deepEqual(
    publishedGroups([
      { rows: [], title: "Shipped" },
      { ahead, rows: [], title: "Ahead" },
      { rows: [], title: "Also shipped" },
    ]).map(({ title }) => title),
    ["Shipped", "Also shipped"],
  );
});
