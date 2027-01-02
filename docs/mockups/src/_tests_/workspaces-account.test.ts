/**
 * The workspace model's account drawings: the install step for each role, an
 * installation connected from GitHub, the repository step over several GitHub
 * accounts, and the CLI form for a repository the App does not read.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { ComponentInstanceRecord } from "@mokly/viewer";

import { selectorInput } from "../components/selector";
import { MockupDocument } from "../document";
import { githubAccounts, sample } from "../fixtures/product";

import { catalogueEntries, viewUsage } from "./catalogue-index";
import {
  actions,
  destination,
  drawnPage,
  facts,
  links,
  stepsDone,
} from "./drawn-page";

const cli = "Publish with the CLI instead";
const viewports = ["desktop", "mobile"] as const;

/** One string prop of a drawn instance, or nothing when it is absent. */
function stringProp(
  instance: ComponentInstanceRecord,
  name: string,
): string | undefined {
  const value = instance.props[name];
  return value?.[0] === "string" ? value[1] : undefined;
}

/** Where the line to the CLI form leads on one page, once per drawing of it. */
function cliLinks(id: string, viewport: (typeof viewports)[number]) {
  return links(drawnPage(id, viewport), cli).map(destination);
}

test("every reader who can create a project is offered the CLI form their workspace reaches", () => {
  // The install step draws a workspace with no connected account, so its line
  // opens the untouched form whose way back is the install step; the
  // repository step draws a connected workspace, so its line opens that form.
  const untouched = "app/account/choose-repository/cli/empty";
  const connected = "app/account/choose-repository/cli";
  const offered = {
    "app/account/install-app": untouched,
    "app/account/install-app/empty": untouched,
    "app/account/install-app/loading": undefined,
    "app/account/install-app/error": untouched,
    "app/account/install-app/desktop": untouched,
    "app/account/install-app/installing": untouched,
    "app/account/install-app/opens-soon": untouched,
    "app/account/install-app/suspended-loading": untouched,
    "app/account/install-app/member": untouched,
    "app/account/install-app/reviewer": undefined,
    "app/account/install-app/connect": undefined,
    "app/account/install-app/connect/empty": undefined,
    "app/account/choose-repository": connected,
    "app/account/choose-repository/empty": connected,
    "app/account/choose-repository/loading": undefined,
    "app/account/choose-repository/error": connected,
    "app/account/choose-repository/suggestion-loading": connected,
    "app/account/choose-repository/open": connected,
    "app/account/choose-repository/one-account": connected,
    "app/account/choose-repository/slug-taken": connected,
    "app/account/choose-repository/config-paths": connected,
    "app/account/choose-repository/config-paths/loading": connected,
    "app/account/choose-repository/config-paths/picked": connected,
    "app/account/choose-repository/private": connected,
    "app/account/choose-repository/private/opening": connected,
    "app/account/choose-repository/private/refused": connected,
    "app/account/choose-repository/private/opens-soon": connected,
    "app/account/choose-repository/private/desktop": connected,
    "app/account/choose-repository/private/desktop/team": connected,
    "app/account/choose-repository/private/member": connected,
    "app/account/choose-repository/private/team": connected,
  };
  for (const [id, form] of Object.entries(offered))
    for (const viewport of viewports)
      assert.deepEqual(
        cliLinks(id, viewport),
        form ? [form] : [],
        id + " " + viewport,
      );
});

test("the install step tells a member and a reviewer who acts, and offers nothing it cannot do", () => {
  for (const [id, title, line] of [
    [
      "app/account/install-app/member",
      "Install the Mokly app",
      "Ask an owner or admin to install it.",
    ],
    [
      "app/account/install-app/reviewer",
      "No projects yet",
      "Ask an owner or admin to create the first project.",
    ],
  ] as const)
    for (const viewport of viewports) {
      const page = drawnPage(id, viewport);
      assert.ok(page.html.includes("<h1>" + title + "</h1>"), id);
      assert.ok(page.html.includes(line), id);
      assert.deepEqual(actions(page), [], id + " draws no action");
      assert.deepEqual(
        links(page, "Back").map(destination),
        ["app/account/create-workspace"],
        id,
      );
      assert.equal(stepsDone(page), 1, id);
    }
});

test("an installation from GitHub is connected to a workspace the reader administers", () => {
  const continueOnGitHub = [["primary", "Continue on GitHub"]];
  for (const viewport of viewports) {
    const id = (slug: string) =>
      "app/account/install-app/connect" + (slug ? "/" + slug : "");
    const chosen = drawnPage(id(""), viewport);
    assert.deepEqual(actions(chosen), continueOnGitHub);
    assert.deepEqual(links(chosen, "Continue on GitHub").map(destination), [
      "app/account/choose-repository",
    ]);
    assert.ok(chosen.html.includes('data-testid="firna-selector"'));
    assert.ok(chosen.html.includes(sample.workspace));
    assert.deepEqual(facts(chosen), []);
    assert.equal(stepsDone(chosen), 1);

    const one = drawnPage(id("one-workspace"), viewport);
    assert.deepEqual(facts(one), [["Workspace", sample.workspace]]);
    assert.ok(!one.html.includes('data-testid="firna-selector"'));
    assert.deepEqual(actions(one), continueOnGitHub);

    const none = drawnPage(id("empty"), viewport);
    assert.ok(
      none.html.includes("Create a workspace to connect this account."),
    );
    assert.deepEqual(actions(none), [["primary", "Create a workspace"]]);
    assert.deepEqual(links(none, "Create a workspace").map(destination), [
      "app/account/create-workspace",
    ]);
    // The reader has no workspace yet, so the strip claims none.
    assert.equal(stepsDone(none), 0);

    const loading = drawnPage(id("loading"), viewport);
    assert.ok(loading.html.includes("Loading your workspaces"));
    assert.ok(loading.html.includes('aria-busy="true"'));
    assert.deepEqual(actions(loading), []);

    const failed = drawnPage(id("error"), viewport);
    assert.ok(failed.html.includes(">Workspaces couldn’t load<"));
    assert.deepEqual(actions(failed), [["primary", "Try again"]]);
    assert.ok(failed.html.includes("<summary>Details</summary>"));

    for (const slug of [
      "",
      "one-workspace",
      "empty",
      "loading",
      "error",
      "connecting",
    ])
      assert.ok(
        drawnPage(id(slug), viewport).html.includes(
          "<h1>Connect a GitHub account</h1>",
        ),
        slug,
      );
  }
  // The action leaves for GitHub, so it carries the GitHub glyph in every view.
  const glyphs: (string | undefined)[] = [];
  for (const entry of catalogueEntries()) {
    if (entry.kind !== "screen") continue;
    if (!entry.path.startsWith("app/account/install-app/connect")) continue;
    for (const view of viewUsage(entry.path))
      for (const instance of view.instances)
        if (
          instance.componentId === "forms/button" &&
          stringProp(instance, "label") === "Continue on GitHub"
        )
          glyphs.push(stringProp(instance, "icon"));
  }
  assert.ok(glyphs.length >= 8);
  assert.deepEqual([...new Set(glyphs)], ["github"]);
});

test("the repository step sends its manage line to where the accounts are kept", () => {
  for (const viewport of viewports) {
    for (const id of [
      "app/account/choose-repository",
      "app/account/choose-repository/empty",
      "app/account/choose-repository/suggestion-loading",
      "app/account/choose-repository/open",
      "app/account/choose-repository/slug-taken",
      "app/account/choose-repository/private",
      "app/account/choose-repository/private/opening",
      "app/account/choose-repository/private/refused",
      "app/account/choose-repository/private/opens-soon",
      "app/account/choose-repository/private/desktop",
      "app/account/choose-repository/private/desktop/team",
      "app/account/choose-repository/private/member",
      "app/account/choose-repository/private/team",
    ]) {
      const [manage, ...more] = links(
        drawnPage(id, viewport),
        "Manage repository access",
      );
      assert.equal(more.length, 0, id);
      assert.equal(destination(manage), "app/settings/github", id);
    }
    const one = drawnPage(
      "app/account/choose-repository/one-account",
      viewport,
    );
    const [manage] = links(one, "Manage repository access");
    assert.equal(destination(manage), undefined);
    assert.ok(
      one.html.includes(
        'href="' + githubAccounts[0].manageUrl + '" target="_blank"',
      ),
    );
    assert.ok(!one.html.includes(githubAccounts[1].name + "/"));
  }
});

test("the open select lists one titled section per account, the chosen repository marked", () => {
  const order = githubAccounts.flatMap((account) => [
    ">" + account.name + "<",
    ...account.repositories.map((repository) => ">" + repository.name + "<"),
  ]);
  for (const viewport of viewports) {
    const open = drawnPage("app/account/choose-repository/open", viewport);
    const list = open.html.slice(
      open.html.indexOf('data-testid="firna-options-list"'),
    );
    const at = order.map((text) => list.indexOf(text));
    assert.ok(
      at.every((index) => index >= 0),
      viewport + " " + at.join(),
    );
    assert.deepEqual(
      [...at].sort((a, b) => a - b),
      at,
      viewport,
    );
    assert.match(list, /aria-label="Search options"/);
    assert.match(list, /role="listbox"/);
    assert.equal(list.match(/aria-selected="true"/g)?.length, 1);
    for (const id of [
      "app/account/choose-repository",
      "app/account/choose-repository/one-account",
    ])
      assert.ok(
        !drawnPage(id, viewport).html.includes("firna-options-list"),
        id + " is drawn closed",
      );
  }
  // The registered select reads its choices from the sections it is given: a
  // value only a section holds shows that section's label on the closed field.
  // It renders on its own page, inside the renderer's wrapper, as Mokly draws
  // a component page.
  const context = { viewport: "desktop", colorScheme: "light" } as const;
  const select = selectorInput.render(
    {
      label: "Repository",
      value: "notes",
      options: [],
      sections: [
        { title: "cal", options: [{ value: "notes", label: "cal/notes" }] },
      ],
    },
    context,
  );
  const html = renderToStaticMarkup(
    createElement(MockupDocument, {
      entry: { kind: "component", path: "forms/selector", title: "Selector" },
      ...context,
      children: select,
    }),
  );
  assert.ok(html.includes(">cal/notes<"));
});
