import assert from "node:assert/strict";
import { test } from "node:test";

import type { Billing } from "../../../api/types";
import { typedLimit } from "../../../settings/panes/billing-pool-facts";
import { emptyAgentPool } from "../../agent-pool-fixture";

import { fact, pane, team } from "./billing-render";

/**
 * The agent pool of the Billing pane, as `billing.md` gives its copy: the
 * pool's facts under the plan, the overage, and the limit that an owner sets
 * and an admin reads. A Team line names the period by the day the billing
 * period renews, as `agent-usage-notices.md` asks.
 *
 * The time zone is west of UTC, so a day drawn from a UTC midnight in the
 * reader's own zone would name the day before.
 */
process.env.TZ = "America/New_York";

/** A Team period part way through its pool, with a $50 limit. */
function teamPool(
  over: Partial<Billing["agentPool"]> = {},
): Billing["agentPool"] {
  return {
    ...emptyAgentPool("team", 3),
    minutesIncluded: 3600,
    minutesUsed: 1140,
    creditsIncludedCents: 2400,
    creditsUsedCents: 1460,
    creditsLeftCents: 940,
    overageLimitCents: 5000,
    ...over,
  };
}

/** A Free workspace that used part of its minutes this calendar month. */
const free: Billing = {
  plan: "free",
  seats: [
    { kind: "editor", inUse: 1, unitAmountCents: 2000 },
    { kind: "collaborator", inUse: 0, unitAmountCents: 500 },
  ],
  subscription: null,
  agentPool: { ...emptyAgentPool("free", 1), minutesUsed: 180 },
  manageable: true,
  checkoutAvailable: true,
};

/** The limit field's input, as the markup draws it. */
function limitField(html: string): string | undefined {
  return html
    .match(/<input\b[^>]*>/g)
    ?.find((tag) => tag.includes('data-testid="field-overage-limit"'));
}

/** The words that describe the limit field, as the markup draws them. */
function limitHint(html: string): string | undefined {
  const hint = /aria-describedby="([^"]+)"/.exec(limitField(html) ?? "")?.[1];
  if (hint === undefined) return undefined;
  return new RegExp(`id="${hint}"[^>]*>([^<]*)<`).exec(html)?.[1];
}

test("an owner on Team reads the pool under the plan and sets the limit", async () => {
  const { html, testIDs } = await pane(team({ agentPool: teamPool() }));
  assert.ok(html.includes(fact("Session minutes", "1,140 of 3,600 used")));
  assert.ok(html.includes(fact("Mokly credits", "$14.60 of $24 used")));
  assert.ok(html.includes(fact("Overage", "$0 until 15 Oct")));
  assert.ok(html.includes(fact("Resets", "15 Oct")));
  // The pool stands under the plan's facts.
  assert.ok(html.indexOf("Monthly total") < html.indexOf("Session minutes"));
  assert.match(limitField(html) ?? "", /value="50"/);
  assert.equal(
    limitHint(html),
    "Whole US dollars a month. Overage costs $0.003 a minute and the list price of credits.",
  );
  assert.ok(!html.includes(fact("Overage limit", "$50 a month")));
  assert.deepEqual(testIDs, ["manage-billing", "save-limit"]);
});

// Catches words picked from the rounded spend, which reaches a limit before
// the exact overage does, and a fact that an older API does not send.
test("the overage fact names the limit once the read says that the overage reached it", async () => {
  const overage = async (over: Partial<Billing["agentPool"]>) =>
    (await pane(team({ agentPool: teamPool(over) }))).html;
  assert.ok(
    (await overage({ overageSpentCents: 1240 })).includes(
      fact("Overage", "$12.40 until 15 Oct"),
    ),
  );

  // 99.1 cents of a $1 limit round up to $1, and room is left.
  assert.ok(
    (
      await overage({ overageSpentCents: 100, overageLimitCents: 100 })
    ).includes(fact("Overage", "$1 until 15 Oct")),
  );

  assert.ok(
    (
      await overage({ overageSpentCents: 5000, overageLimitReached: true })
    ).includes(fact("Overage", "$50 of your $50 limit")),
  );

  // An owner can lower the limit below what the period already spent.
  assert.ok(
    (
      await overage({
        overageSpentCents: 3050,
        overageLimitCents: 2000,
        overageLimitReached: true,
      })
    ).includes(fact("Overage", "$30.50 of your $20 limit")),
  );

  // A limit of zero is no limit the overage reached: nothing was chosen.
  assert.ok(
    (await overage({ overageLimitCents: 0 })).includes(
      fact("Overage", "$0 until 15 Oct"),
    ),
  );
});

test("an admin reads the limit as a fact, with no field and no control", async () => {
  const { html, testIDs } = await pane(
    team({ manageable: false, agentPool: teamPool() }),
  );
  assert.ok(html.includes(fact("Session minutes", "1,140 of 3,600 used")));
  assert.ok(html.includes(fact("Overage limit", "$50 a month")));
  assert.equal(limitField(html), undefined);
  assert.deepEqual(testIDs, []);
});

/** The line that says why the period's overage is on hold, as drawn. */
function onHold(line: string): string {
  return `<p class="fo-copy">${line}</p>`;
}

/** The markup of the pool's section, from its heading to its end. */
function poolSection(html: string): string {
  const start = html.indexOf(">Agents</h2>");
  return html.slice(start, html.indexOf("</section>", start));
}

// Catches a cause drawn in the words of another, a line drawn above the
// field or its helper, and a line that pushes Save limit above it.
test("an owner reads why overage is on hold between the limit and Save limit", async () => {
  const causes = [
    "deletion-started",
    "no-billing-period",
    "price-unverified",
    "trial",
    "metered-item-unconfirmed",
  ] as const;
  const lines = {
    "deletion-started":
      "Overage stopped when an owner started to delete this workspace.",
    "no-billing-period":
      "Overage is on hold until Mokly can confirm this workspace’s billing period.",
    "price-unverified":
      "Overage is on hold until Mokly confirms its overage billing.",
    trial: "Overage is on hold until the trial ends.",
    "metered-item-unconfirmed":
      "Overage is on hold until Mokly sets it up for this workspace.",
  } as const;
  for (const cause of causes) {
    const { html, testIDs } = await pane(
      team({ agentPool: teamPool({ overageUnavailable: cause }) }),
    );
    const pool = poolSection(html);
    const at = pool.indexOf(onHold(lines[cause]));
    assert.ok(pool.indexOf("of credits.</div>") < at, cause);
    assert.ok(at < pool.indexOf('class="fo-write-frame"'), cause);
    assert.equal(pool.split("<p ").length, 2, cause);
    // Save limit stays, so an owner can save a limit for later.
    assert.deepEqual(testIDs, ["manage-billing", "save-limit"], cause);
  }
});

test("an admin reads the same line under the limit fact", async () => {
  const { html } = await pane(
    team({
      manageable: false,
      agentPool: teamPool({ overageUnavailable: "metered-item-unconfirmed" }),
    }),
  );
  assert.ok(
    poolSection(html).endsWith(
      fact("Overage limit", "$50 a month") +
        "</div></dl>" +
        onHold("Overage is on hold until Mokly sets it up for this workspace."),
    ),
  );
});

/**
 * A Team billing read as parsed JSON gives it, with a cause that this build
 * does not know, as a later API could send.
 */
function laterCause(): Billing {
  const read: Billing = JSON.parse(
    JSON.stringify({
      ...team(),
      agentPool: { ...teamPool(), overageUnavailable: "paused" },
    }),
  );
  return read;
}

// Catches a line drawn without a cause, an empty or wrong line for a cause
// that this build does not know, and a line on Free, whose pool reads
// `no-billing-period` and has no limit.
test("a pool without a cause that this build knows draws no line", async () => {
  const reads: readonly (readonly [string, Billing])[] = [
    ["no cause", team({ agentPool: teamPool() })],
    ["no cause, read by an admin", team({ manageable: false })],
    ["an unknown cause", laterCause()],
    [
      "an unknown cause, read by an admin",
      { ...laterCause(), manageable: false },
    ],
    ["Free", free],
  ];
  for (const [name, read] of reads) {
    const pool = poolSection((await pane(read)).html);
    assert.ok(pool.includes("Session minutes"), name);
    assert.ok(!pool.includes("<p "), name);
  }
});

test("the helper states only the minute price that the read carries", async () => {
  const priced = async (millicents: number | null) =>
    (
      await pane(
        team({ agentPool: teamPool({ overageMinuteMillicents: millicents }) }),
      )
    ).html;
  const unpriced = await priced(null);
  assert.equal(limitHint(unpriced), "Whole US dollars a month.");
  assert.ok(!unpriced.includes("Overage costs"));
  // A price is written from its whole thousandths of a cent, never cut or
  // rounded, with at least three decimals.
  assert.equal(
    limitHint(await priced(250)),
    "Whole US dollars a month. Overage costs $0.0025 a minute and the list price of credits.",
  );
  assert.equal(
    limitHint(await priced(1000)),
    "Whole US dollars a month. Overage costs $0.010 a minute and the list price of credits.",
  );
});

test("a Team read without credit and overage amounts leaves those facts out", async () => {
  const { html } = await pane(
    team({
      agentPool: teamPool({
        creditsIncludedCents: null,
        creditsUsedCents: null,
        creditsLeftCents: null,
        overageSpentCents: null,
      }),
    }),
  );
  assert.ok(html.includes(fact("Session minutes", "1,140 of 3,600 used")));
  assert.ok(html.includes(fact("Resets", "15 Oct")));
  // The pane still names the overage in its limit field and its helper, so
  // only the fact terms are absent.
  assert.ok(!html.includes("<dt>Mokly credits</dt>"));
  assert.ok(!html.includes("<dt>Overage</dt>"));
});

test("Free reads its minutes and the first of next month, and no limit", async () => {
  const { html, testIDs } = await pane(free);
  assert.ok(html.includes(fact("Session minutes", "180 of 300 used")));
  // The Free pool resets at midnight UTC on the first of the month.
  assert.ok(html.includes(fact("Resets", "1 Nov")));
  assert.ok(!html.includes("Mokly credits"));
  assert.ok(!html.includes("Overage"));
  assert.equal(limitField(html), undefined);
  // The pool stands between the headline and the Team section.
  const headline = html.indexOf("Free for open-source catalogues");
  const pool = html.indexOf("Session minutes");
  const team = html.indexOf(fact("Editor", "$20 a month"));
  assert.ok(headline < pool && pool < team);
  assert.deepEqual(testIDs, ["upgrade-to-team"]);
});

test("the limit field takes the usual typings of a whole amount", () => {
  // Each typed text, and the whole US dollars it saves; undefined leaves
  // Save limit disabled.
  const cases: readonly (readonly [string, number | undefined])[] = [
    ["50", 50],
    ["0", 0],
    [" 25 ", 25],
    ["050", 50],
    ["$50", 50],
    ["1,000", 1000],
    ["$1,000", 1000],
    ["12,345,678", 12345678],
    ["50.00", 50],
    ["$1,000.00", 1000],
    ["2147483647", 2147483647],
    ["2,147,483,647", 2147483647],
    ["2147483648", undefined],
    ["", undefined],
    ["   ", undefined],
    ["$", undefined],
    ["50,00", undefined],
    ["1,00", undefined],
    ["1,0000", undefined],
    [",100", undefined],
    ["100,", undefined],
    ["1.000", undefined],
    ["50.5", undefined],
    ["50.", undefined],
    ["50.000", undefined],
    [".00", undefined],
    ["-5", undefined],
    ["50 USD", undefined],
    ["$$50", undefined],
  ];
  for (const [text, saves] of cases) {
    assert.equal(typedLimit(text), saves, JSON.stringify(text));
  }
});
