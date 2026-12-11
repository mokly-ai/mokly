import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";

import { answers, failures } from "../resource-doubles";

import { day, overview } from "./overview-fixture";
import { drawAt, links, texts } from "./render";
import { reader } from "./session-doubles";

async function overviewScreen() {
  const { OperatorOverviewScreen } = await import("../../operator/overview");
  return createElement(OperatorOverviewScreen);
}

function reset() {
  answers.clear();
  failures.clear();
  reader.operator = true;
}

test("the builds card ranks each result with its count and share, and rates the builds that ran to a result", async () => {
  reset();
  answers.set("operator-overview", overview);
  const { html } = drawAt("/admin", await overviewScreen());
  const shown = texts(html);
  // 3,912 of 3,912 + 287 + 14: cancelled and superseded builds do not count.
  assert.ok(
    shown.includes("Builds Last 30 days · 4,950 builds 92.9% Success rate"),
    shown,
  );
  assert.ok(
    shown.includes(
      "Published 3,912 79% Superseded 641 13% Failed 287 5.8% Cancelled 96 1.9% Timed out 14 0.3%",
    ),
    shown,
  );
  assert.match(html, /<ul class="fo-parts" aria-label="Builds by result">/);
  assert.ok(
    shown.includes(
      "Billing Subscriptions 58 Editor seats 214 Collaborator seats 97 Revenue Stripe Dashboard",
    ),
    shown,
  );
  assert.deepEqual(
    links(html).filter(([, text]) => text === "Stripe Dashboard"),
    [["https://dashboard.stripe.com/", "Stripe Dashboard"]],
  );

  answers.set("operator-overview", {
    ...overview,
    builds: {
      published: 0,
      failed: 0,
      timedOut: 0,
      cancelled: 0,
      superseded: 0,
    },
  });
  const none = texts(drawAt("/admin", await overviewScreen()).html);
  assert.ok(
    none.includes("Builds Last 30 days No builds in the last 30 days."),
    none,
  );
  assert.doesNotMatch(none, /Success rate/);
  reset();
});

test("the daily history lists the 14 newest stored days, newest first", async () => {
  reset();
  const history = Array.from({ length: 20 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 8, 30 - index));
    return day(
      date.toISOString().slice(0, 10),
      1000 + 20 - index,
      index,
      600,
      400,
      0,
    );
  });
  answers.set("operator-overview", { ...overview, history });
  const { html } = drawAt("/admin", await overviewScreen());
  const table = html.slice(html.indexOf('aria-label="Daily history"'));
  const days = [
    ...table.matchAll(/fo-table-cell-day[^>]*>.*?cell-value">([^<]*)</g),
  ].map((match) => match[1]);
  assert.equal(days.length, 14);
  assert.deepEqual([days[0], days[13]], ["30 Sep", "17 Sep"]);
  assert.ok(
    texts(table).includes(
      "Day 30 Sep Users 1,020 Sign-ups 0 Builds 151 30-day active 600",
    ),
  );
  reset();
});
