/**
 * The decisions of the signed-in island, which sends a signed-in reader who
 * arrives at the home from outside the site to `/dashboard`, as
 * docs/protocol/cloud/marketing-site.md#signed-in-readers fixes them. Each
 * case runs the shipped island source against a stub page view. The last
 * case reads the built pages.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

import { NOT_FOUND_ROUTE } from "../src/metadata.js";
import { SITE_PATHS } from "../src/navigation.js";

import { attribute, byTag } from "./helpers/html.js";
import { builtFile, builtPage } from "./helpers/site-output.js";

const SOURCE = readFileSync(
  path.resolve(import.meta.dirname, "../src/components/signed-in-island.js"),
  "utf8",
);

const ORIGIN = "https://mokly.ai";

/** How a view of the home starts. */
interface ViewOptions {
  /** The app's key, absent when undefined, or `throws` for refused storage. */
  readonly key?: string | undefined;
  /** The referrer, empty for a typed address or a bookmark. */
  readonly referrer?: string;
  /** The navigation type, or `none` when the browser gives no entry. */
  readonly navigation?: "navigate" | "back_forward" | "reload" | "none";
}

/** What the island did to one view. */
interface Outcome {
  readonly moved: readonly string[];
  readonly hidden: boolean;
}

function openHome(options: ViewOptions): Outcome {
  const moved: string[] = [];
  const style: { visibility?: string } = {};
  const { key, navigation = "navigate" } = options;
  const localStorage = {
    getItem: (name: string) => {
      if (key === "throws") throw new Error("The operation is insecure.");
      return name === "mokly.signed-in" ? (key ?? null) : null;
    },
  };
  const context = vm.createContext({
    URL,
    document: {
      documentElement: { style },
      referrer: options.referrer ?? "",
    },
    location: {
      origin: ORIGIN,
      replace: (address: string) => void moved.push(address),
    },
    performance: {
      getEntriesByType: (type: string) =>
        type === "navigation" && navigation !== "none"
          ? [{ type: navigation }]
          : [],
    },
    window: { localStorage },
  });
  vm.runInContext(SOURCE, context);
  return { moved, hidden: style.visibility === "hidden" };
}

const MOVED: Outcome = { moved: ["/dashboard"], hidden: true };
const STAYED: Outcome = { moved: [], hidden: false };

test("a signed-in reader who arrives from outside the site moves to the dashboard", () => {
  for (const referrer of [
    "",
    "https://www.google.com/",
    "https://mokly.ai.example.com/",
    "http://mokly.ai/",
    "not a url",
  ]) {
    assert.deepEqual(openHome({ key: "1", referrer }), MOVED, referrer);
  }
});

test("a link inside the site shows the home", () => {
  for (const referrer of [
    `${ORIGIN}/docs/`,
    `${ORIGIN}/sign-in`,
    `${ORIGIN}/`,
  ]) {
    assert.deepEqual(openHome({ key: "1", referrer }), STAYED, referrer);
  }
});

test("Back, Forward, reload and an unknown navigation show the home", () => {
  for (const navigation of ["back_forward", "reload", "none"] as const) {
    assert.deepEqual(openHome({ key: "1", navigation }), STAYED, navigation);
  }
});

test("no key, another value or storage that throws shows the home", () => {
  for (const key of [undefined, "", "0", "true", "throws"] as const) {
    assert.deepEqual(openHome({ key }), STAYED, String(key));
  }
});

/** The source of the first script in a built page's head. */
function headScript(route: string): string {
  const [head] = byTag(builtPage(route), "head");
  assert.ok(head, `${route}: a head`);
  const [script] = byTag(head, "script");
  assert.ok(script, `${route}: a head script`);
  const source = attribute(script, "src");
  assert.ok(
    source !== undefined && source.startsWith("/_astro/"),
    `${route}: a built head script`,
  );
  return builtFile(source);
}

test("only the home's head script moves the reader, before the scheme island", () => {
  const home = headScript(SITE_PATHS.home);
  assert.ok(home.includes("mokly.signed-in"));
  assert.ok(
    home.indexOf("mokly.signed-in") < home.indexOf("mokly.site.scheme"),
    "the move comes before the scheme island",
  );
  for (const route of [SITE_PATHS.docs, SITE_PATHS.pricing, NOT_FOUND_ROUTE]) {
    const script = headScript(route);
    assert.ok(script.includes("mokly.site.scheme"), route);
    assert.ok(!script.includes("mokly.signed-in"), route);
  }
});
