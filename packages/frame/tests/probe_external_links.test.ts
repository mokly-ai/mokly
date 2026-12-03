import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import { classifyLocalActivation } from "../src/adapters/same_origin_navigation.js";

import { runtimeFixture } from "./probe_runtime_fixture.js";

function linksFixture(t: TestContext) {
  const fixture = runtimeFixture(t, classifyLocalActivation);
  const { doc, win } = fixture;
  (
    win as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL("https://frames.test/view/home/");
  doc.body.innerHTML = `<a id="external" href="https://example.com/docs?q=1#top">Docs</a>
<a id="insecure" href="http://example.com/">Plain</a>
<a id="relative" href="../pricing/">Pricing</a>
<a id="own" href="https://frames.test/other/">Own origin</a>
<a id="download" href="https://example.com/file.zip" download>File</a>
<a id="mail" href="mailto:team@example.com">Mail</a>
<a id="marked" href="../details/" data-mokly-link="details">Details</a>`;
  // A reader's click, unless `trusted` is false, as for a click that page
  // script dispatches.
  const activate = (
    id: string,
    init: MouseEventInit = {},
    type: "click" | "auxclick" = "click",
    trusted = true,
  ) => {
    const event = new win.MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      ...init,
    });
    Object.defineProperty(event, "isTrusted", { value: trusted });
    doc.getElementById(id)!.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { ...fixture, activate };
}

test("an activated link to another web origin is reported in place of its native navigation", (t) => {
  const { runtime, events, activate } = linksFixture(t);
  runtime.__subscribe(["navigation", "external-link"]);
  assert.equal(activate("external"), true);
  assert.equal(activate("insecure", { metaKey: true }), true);
  assert.equal(activate("external", { button: 1 }, "auxclick"), true);
  assert.deepEqual(events, [
    { type: "external-link", url: "https://example.com/docs?q=1#top" },
    { type: "external-link", url: "http://example.com/" },
    { type: "external-link", url: "https://example.com/docs?q=1#top" },
  ]);
});

test("own-origin, download, Alt, non-web, and marked links are no external links", (t) => {
  const { runtime, events, activate } = linksFixture(t);
  runtime.__subscribe(["navigation", "external-link"]);
  for (const id of ["relative", "own", "download", "mail"])
    assert.equal(activate(id), false, id);
  assert.equal(activate("external", { altKey: true }), false);
  assert.equal(activate("marked"), true);
  assert.deepEqual(events, [
    {
      type: "navigation",
      navigation: {
        screenPath: "details",
        target: { kind: "self" },
        activation: "primary",
      },
    },
  ]);
});

test("an external link stays native while the host does not subscribe to external links", (t) => {
  const { runtime, events, activate } = linksFixture(t);
  runtime.__subscribe(["navigation"]);
  assert.equal(activate("external"), false);
  assert.deepEqual(events, []);
});

test("an external link click that page script dispatches stays native", (t) => {
  const { runtime, events, activate } = linksFixture(t);
  runtime.__subscribe(["navigation", "external-link"]);
  assert.equal(activate("external", {}, "click", false), false);
  assert.deepEqual(events, []);
});
