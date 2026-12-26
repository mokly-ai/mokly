import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";

import { ComparisonEvidence } from "../src/comparison-evidence/comparison-evidence.js";

import { CHEVRON, part, staticItem, title } from "./evidence-card-fixture.js";

const FILES = {
  lead: "Changes to these files may affect this component:",
  stylesheets: [
    {
      path: "styles/a.css",
      outcomes: [
        {
          lead: "Changed styles that apply to this component:",
          selectors: [".a", ".z"],
        },
        { lead: "Changed styles that apply to this variant.", selectors: [] },
      ],
    },
    { path: "styles/c.css", outcomes: [] },
  ],
};

const EXCLUDED = {
  paths: ["styles/x.css", "styles/y.css"],
  sentence:
    "These stylesheets changed, but none of the changed styles apply to this variant.",
};

test("the facts follow the designs' order with the shell's text nodes", () => {
  const markup = renderToString(
    <ComparisonEvidence
      changedComponents={[
        {
          href: "/view/components/action/",
          key: "components/action",
          title: "Action",
        },
      ]}
      excluded={EXCLUDED}
      files={FILES}
      ignored={["clock", "ad"]}
      inputChanges={[
        {
          after: '{"label": "Get started"}',
          before: '{"label": "Go"}',
          colorScheme: "light",
          instanceId: "footer",
          key: "footer/desktop/light",
          title: "Action",
          viewport: "desktop",
        },
      ]}
      mark="data-workspace-evidence"
      noChanges="No changes to this variant."
      previousPath="old/place"
      reasons={[
        { key: "added/0", text: "Added to this branch." },
        { key: "material/2", text: "Rendered content changed." },
      ]}
      savedProps={{ after: '{"a": 2}', before: '{"a": 1}' }}
      sharedImpact="Changed components that this variant uses affect its preview."
    />,
  );
  assert.equal(
    markup,
    '<section class="mbk-comparison-evidence mbk-reset" data-workspace-evidence="">' +
      '<p class="mbk-reset">The previous version is at<!-- --> <code class="mbk-code mbk-reset">old/place</code>, where it was before the move.</p>' +
      '<p class="mbk-reset">Added to this branch.</p><p class="mbk-reset">Rendered content changed.</p>' +
      '<p class="mbk-reset">Changes to these files may affect this component:</p>' +
      '<ul class="mbk-evidence-list mbk-evidence-files mbk-reset" role="list"><li class="mbk-reset"><details class="mbk-evidence-file mbk-reset" open="">' +
      `<summary class="mbk-evidence-file-head mbk-reset">${CHEVRON} ${title("a.css", "styles/")} ` +
      '<span class="mbk-evidence-count mbk-reset"><span aria-hidden="true" class="mbk-reset">2</span><span class="mbk-evidence-count-text mbk-reset">2 changed styles</span></span></summary>' +
      '<div class="mbk-evidence-file-body mbk-reset"><p class="mbk-reset">Changed styles that apply to this component:</p>' +
      `<ul class="mbk-evidence-list mbk-evidence-selectors mbk-reset" role="list"><li class="mbk-reset"><code class="mbk-reset">${part(".a")}</code></li><li class="mbk-reset"><code class="mbk-reset">${part(".z")}</code></li></ul>` +
      '<p class="mbk-reset">Changed styles that apply to this variant.</p></div></details></li>' +
      `${staticItem("c.css", "styles/")}</ul>` +
      '<p class="mbk-reset">These stylesheets changed, but none of the changed styles apply to this variant.</p><p class="mbk-reset">Examined and excluded:</p>' +
      `<ul class="mbk-evidence-list mbk-evidence-excluded mbk-reset" role="list">${staticItem("x.css", "styles/")}${staticItem("y.css", "styles/")}</ul>` +
      '<h3 class="mbk-reset">Action<!-- --> · <!-- -->footer<!-- --> · <!-- -->desktop<!-- --> ·<!-- --> <!-- -->light</h3><p class="mbk-reset">Before</p><pre class="mbk-reset">{&quot;label&quot;: &quot;Go&quot;}</pre><p class="mbk-reset">Current</p><pre class="mbk-reset">{&quot;label&quot;: &quot;Get started&quot;}</pre>' +
      '<p class="mbk-reset">Changed component:<!-- --> <a class="mbk-reset" href="/view/components/action/">Action</a></p>' +
      '<p class="mbk-reset">Excluded content: <!-- -->clock, ad<!-- -->.</p>' +
      '<p class="mbk-reset">Changed components that this variant uses affect its preview.</p>' +
      '<h3 class="mbk-reset">Saved props changed</h3><p class="mbk-reset">Before</p><pre class="mbk-reset">{&quot;a&quot;: 1}</pre><p class="mbk-reset">Current</p><pre class="mbk-reset">{&quot;a&quot;: 2}</pre>' +
      '<p class="mbk-reset">No changes to this variant.</p></section>',
  );
});

test("a saved variant follows the reasons, and says when its saved props stayed the same", () => {
  const reasons = [{ key: "material/0", text: "Rendered content changed." }];
  assert.equal(
    renderToStaticMarkup(
      <ComparisonEvidence
        mark="data-workspace-evidence"
        reasons={reasons}
        savedVariant={{ savedPropsUnchanged: true, title: "Default" }}
      />,
    ),
    `<section class="mbk-comparison-evidence mbk-reset" data-workspace-evidence=""><p class="mbk-reset">Rendered content changed.</p>` +
      '<dl class="mbk-props mbk-reset"><div class="mbk-reset"><dt class="mbk-reset">Saved variant</dt><dd class="mbk-reset">Default</dd></div><div class="mbk-reset"><dt class="mbk-reset">Saved props</dt><dd class="mbk-reset">Unchanged</dd></div></dl></section>',
  );
  assert.equal(
    renderToStaticMarkup(
      <ComparisonEvidence
        mark="data-workspace-evidence"
        savedVariant={{ savedPropsUnchanged: false, title: "Compact" }}
      />,
    ),
    `<section class="mbk-comparison-evidence mbk-reset" data-workspace-evidence="">` +
      '<dl class="mbk-props mbk-reset"><div class="mbk-reset"><dt class="mbk-reset">Saved variant</dt><dd class="mbk-reset">Compact</dd></div></dl></section>',
  );
});

test("a page's evidence is its files, its exclusions, and its terminal line", () => {
  assert.equal(
    renderToStaticMarkup(
      <ComparisonEvidence
        excluded={{
          paths: ["mockups/page.css"],
          sentence:
            "This stylesheet changed, but none of the changed styles apply to this page.",
        }}
        mark="data-page-evidence"
        noChanges="No changes to this page."
      />,
    ),
    `<section class="mbk-comparison-evidence mbk-reset" data-page-evidence=""><p class="mbk-reset">This stylesheet changed, but none of the changed styles apply to this page.</p><p class="mbk-reset">Examined and excluded:</p>` +
      `<ul class="mbk-evidence-list mbk-evidence-excluded mbk-reset" role="list">${staticItem("page.css", "mockups/")}</ul><p class="mbk-reset">No changes to this page.</p></section>`,
  );
});

test("files and exclusions without entries draw nothing", () => {
  assert.equal(
    renderToStaticMarkup(
      <ComparisonEvidence
        excluded={{ paths: [], sentence: "unused" }}
        files={{ lead: "unused", stylesheets: [] }}
        mark="data-page-evidence"
      />,
    ),
    `<section class="mbk-comparison-evidence mbk-reset" data-page-evidence=""></section>`,
  );
});

test("each changed component links to its page", () => {
  render(
    <ComparisonEvidence
      changedComponents={[
        { href: "/view/components/action/", key: "a", title: "Action" },
        { href: "/view/components/badge/", key: "b", title: "Badge" },
      ]}
      mark="data-workspace-evidence"
    />,
  );
  assert.deepEqual(
    screen
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]),
    [
      ["Action", "/view/components/action/"],
      ["Badge", "/view/components/badge/"],
    ],
  );
});

test("a use case's changed steps follow the reason sentences, each a link with its step's title, before the saved variant and the files", () => {
  assert.equal(
    renderToStaticMarkup(
      <ComparisonEvidence
        changedSteps={[
          {
            href: "/view/screens/welcome/",
            key: "welcome",
            title: "Open the welcome screen",
          },
          {
            href: "/view/screens/details/",
            key: "details",
            title: "Read the details",
          },
        ]}
        files={{
          lead: "Changes to these files may affect this screen:",
          stylesheets: [{ path: "styles/a.css", outcomes: [] }],
        }}
        mark="data-workspace-evidence"
        reasons={[
          {
            key: "metadata/0",
            text: "Page details or saved examples changed.",
          },
        ]}
        savedVariant={{ savedPropsUnchanged: false, title: "Default" }}
      />,
    ),
    `<section class="mbk-comparison-evidence mbk-reset" data-workspace-evidence="">` +
      '<p class="mbk-reset">Page details or saved examples changed.</p>' +
      '<p class="mbk-reset">Changed step: <a class="mbk-reset" href="/view/screens/welcome/">Open the welcome screen</a></p>' +
      '<p class="mbk-reset">Changed step: <a class="mbk-reset" href="/view/screens/details/">Read the details</a></p>' +
      '<dl class="mbk-props mbk-reset"><div class="mbk-reset"><dt class="mbk-reset">Saved variant</dt><dd class="mbk-reset">Default</dd></div></dl>' +
      `<p class="mbk-reset">Changes to these files may affect this screen:</p><ul class="mbk-evidence-list mbk-evidence-files mbk-reset" role="list">${staticItem("a.css", "styles/")}</ul></section>`,
  );
});

test("the outcome line of each compared frame is a list named Compared frames, before every other fact", () => {
  render(
    <ComparisonEvidence
      mark="data-workspace-evidence"
      outcomes={[
        "Desktop · Light · Screen changed",
        "Mobile · Dark · No changes to this screen · Light only",
      ]}
      previousPath="old/place"
      reasons={[{ key: "material/0", text: "Rendered content changed." }]}
    />,
  );
  const list = screen.getByRole("list", { name: "Compared frames" });
  assert.deepEqual(
    [...list.children].map((item) => item.textContent),
    [
      "Desktop · Light · Screen changed",
      "Mobile · Dark · No changes to this screen · Light only",
    ],
  );
  assert.equal(list.previousElementSibling, null);
  assert.equal(
    list.nextElementSibling?.textContent,
    "The previous version is at old/place, where it was before the move.",
  );
});

test("evidence without outcome lines draws no Compared frames list", () => {
  render(<ComparisonEvidence mark="data-workspace-evidence" outcomes={[]} />);
  assert.deepEqual(
    screen
      .queryAllByRole("list", { name: "Compared frames" })
      .map((list) => list.outerHTML),
    [],
  );
});
