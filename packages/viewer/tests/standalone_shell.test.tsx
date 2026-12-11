import assert from "node:assert/strict";
import { test } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import {
  MoklyVersionError,
  VERSION_ERROR_MESSAGE,
} from "../src/catalogue/version_error.js";
import { readStandalonePreferences } from "../src/standalone/preferences.js";
import { StandaloneShell, type ShellWindow } from "../src/standalone/shell.js";
import { VersionFailure } from "../src/standalone/version_failure.js";

function storage(values: Record<string, string>) {
  return { getItem: (key: string) => values[key] ?? null };
}

/** A window whose index never arrives, with an appearance when one is given. */
function pendingWindow(): ShellWindow {
  return {
    location: { href: "http://localhost:4810/view/guide/", reload() {} },
    fetch: () => new Promise<Response>(() => {}),
  } as unknown as ShellWindow;
}

test("the standalone shell paints its loading state before the index arrives", () => {
  const html = renderToStaticMarkup(
    <StandaloneShell
      preferences={{ colorScheme: "light" }}
      win={pendingWindow()}
    />,
  );
  assert.equal(
    html,
    '<div aria-busy="true" class="mbk mbk-empty mbk-reset" tabindex="-1" data-mokly-theme="auto"><p class="mbk-reset" role="status">Loading catalogue…</p></div>',
  );
});

test("the loading root states the document's appearance", () => {
  const html = renderToStaticMarkup(
    <StandaloneShell
      preferences={{ colorScheme: "dark" }}
      initialAppearance={{ theme: "dark", scheme: "dark" }}
      win={pendingWindow()}
    />,
  );
  assert.match(
    html,
    /^<div[^>]* class="mbk mbk-empty mbk-reset"[^>]* data-mokly-theme="dark">/u,
  );
});

test("a version failure shows the one headline and Reload", () => {
  const html = renderToStaticMarkup(
    <VersionFailure
      error={new MoklyVersionError("catalogue", 12, 11)}
      reload={() => undefined}
      root={{ kind: "standalone", theme: "dark" }}
    />,
  );
  assert.equal(
    VERSION_ERROR_MESSAGE,
    "This catalogue needs a compatible viewer",
  );
  assert.equal(
    html,
    '<div class="mbk mbk-empty mbk-reset" data-mokly-version-error="" role="alert" data-mokly-theme="dark"><h2 class="mbk-reset">This catalogue needs a compatible viewer</h2><button class="mbk-empty-link mbk-reset" type="button">Reload</button></div>',
  );
});

test("stored preferences restore disclosures, Details, clamped panel widths, and Inspect's split", () => {
  const preferences = readStandalonePreferences(
    {
      innerWidth: 1200,
      localStorage: storage({
        "mokly:nav-disclosure:v4": JSON.stringify({
          "section:specs": false,
          "folder:specs:product": "yes",
        }),
        "mokly:navigation-width:v1": "9999",
        "mokly:panel-width:v1": "9999",
        "mokly:inspect-split:v1": "0.55",
      }),
    },
    "dark",
  );
  assert.deepEqual(preferences, {
    colorScheme: "dark",
    disclosures: { "section:specs": false },
    inspectShare: 0.55,
    navigationMaximum: 480,
    navigationWidth: 480,
    panelMaximum: 480,
    panelWidth: 480,
  });
  const narrow = readStandalonePreferences(
    {
      innerWidth: 500,
      localStorage: storage({
        "mokly:navigation-width:v1": "100",
        "mokly:panel-width:v1": "470",
      }),
    },
    "light",
  );
  assert.equal(narrow.navigationWidth, 192);
  // A narrow window keeps the chosen width, which shows within its bound.
  assert.equal(narrow.panelWidth, 470);
  assert.equal(narrow.panelMaximum, 250);
  // A split that is no share above 0 and up to 1 is a missing preference.
  for (const stored of ["0", "1.5", "", "half"])
    assert.equal(
      readStandalonePreferences(
        {
          innerWidth: 500,
          localStorage: storage({ "mokly:inspect-split:v1": stored }),
        },
        "light",
      ).inspectShare,
      undefined,
      stored,
    );
});

test("a blocked or invalid store is a missing preference", () => {
  const blocked = {
    getItem() {
      throw new Error("blocked");
    },
  };
  assert.deepEqual(
    readStandalonePreferences(
      { innerWidth: 900, localStorage: blocked },
      "light",
    ),
    {
      colorScheme: "light",
      disclosures: {},
      navigationMaximum: 450,
      panelMaximum: 450,
    },
  );
  assert.deepEqual(
    readStandalonePreferences(
      {
        innerWidth: 900,
        localStorage: storage({
          "mokly:nav-disclosure:v4": "not json",
          "mokly:navigation-width:v1": "wide",
          "mokly:panel-width:v1": "wide",
        }),
      },
      "light",
    ),
    {
      colorScheme: "light",
      disclosures: {},
      navigationMaximum: 450,
      panelMaximum: 450,
    },
  );
});
