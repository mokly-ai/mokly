import "./dom.js";

import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";

import { AgentComposerAttachments } from "../src/agent-composer/agent-composer.js";
import { AgentTurnFoot } from "../src/agent-files/agent-files.js";
import { AgentPromptAttachments } from "../src/agent-log/agent-log.js";
import { AgentStartSteps } from "../src/agent-start-steps/agent-start-steps.js";
import { AgentWork } from "../src/agent-work/agent-work.js";
import { ComparisonEvidence } from "../src/comparison-evidence/comparison-evidence.js";
import { InspectVariants } from "../src/inspect-panel/inspect-panel.js";
import { LayersTree } from "../src/layers-tree/layers-tree.js";
import { PlainList } from "../src/plain-list/plain-list.js";
import { UsageList } from "../src/usage-list/usage-list.js";

import { READY, ROWS } from "./layers-tree-fixture.js";

/** Each component that draws a list without markers, with one item or more. */
const LISTS: Readonly<Record<string, ReactElement>> = {
  "the compared frames": (
    <ComparisonEvidence
      mark="data-workspace-evidence"
      outcomes={["Desktop · Light · Screen changed"]}
    />
  ),
  "the Used by list": (
    <UsageList
      affected={[]}
      usedBy={[
        {
          id: "home",
          key: "home",
          kind: "screen",
          removed: false,
          title: "Home",
          use: { direct: true, instances: 1 },
        },
      ]}
    />
  ),
  "the Variants list": (
    <InspectVariants
      variants={[{ current: true, key: "home", label: "Home", path: "home" }]}
    />
  ),
  "the rows of a static Layers tree": (
    <LayersTree
      count="4 frames"
      head={READY}
      interactive={false}
      rows={ROWS}
      separator={{}}
    />
  ),
  "the steps of a turn": (
    <AgentWork
      disclosureGlyph={<svg />}
      open
      steps={[{ kind: "message", glyph: <svg />, text: "The hero is narrow." }]}
      summary="1 message"
      who="Claude"
    />
  ),
  "the steps of a start": (
    <AgentStartSteps
      glyphs={{ done: <svg />, running: <svg />, waiting: <svg /> }}
      steps={[{ label: "Created the branch", state: "done" }]}
      title="Starting the sandbox"
      words={{ done: "Done", running: "Running", waiting: "Waiting" }}
    />
  ),
  "the changed files of a turn": (
    <AgentTurnFoot
      fileGlyph={<svg />}
      files={[
        {
          key: "hero",
          name: "hero.css",
          added: 3,
          removed: 0,
          label: "hero.css, 3 added, 0 removed",
        },
      ]}
      time="1m 48s"
    />
  ),
  "the attachments of a sent message": (
    <AgentPromptAttachments
      attachments={[]}
      label="Attachments"
      lead={<span>Context</span>}
    />
  ),
  "the attachments of a draft": (
    <AgentComposerAttachments
      attachments={[]}
      label="Attachments"
      lead={<span>Context</span>}
      removeGlyph={<svg />}
      retryGlyph={<svg />}
    />
  ),
};

test("each list without markers states its list role, which Safari drops", () => {
  // Testing Library finds a list with or without the attribute, so the test
  // reads the attribute.
  for (const [name, list] of Object.entries(LISTS)) {
    const { container } = render(list);
    assert.deepEqual(
      Array.from(container.querySelectorAll("ul, ol"), (element) =>
        element.getAttribute("role"),
      ),
      ["list"],
      name,
    );
    cleanup();
  }
});

test("a plain list is a ul, or an ol for items in an order, with its own class and name", () => {
  const { container } = render(
    <>
      <PlainList className="files">
        <li>One</li>
      </PlainList>
      <PlainList as="ol" className="stages" label="Stages">
        <li>One</li>
      </PlainList>
    </>,
  );
  assert.equal(
    container.innerHTML,
    '<ul class="mbk-plain-list files mbk-reset" role="list"><li>One</li></ul>' +
      '<ol aria-label="Stages" class="mbk-plain-list stages mbk-reset" role="list"><li>One</li></ol>',
  );
});
