import "../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { act, render, screen } from "@testing-library/react";
import { createElement } from "react";

import type { Configuration, Workspace } from "../../api/types";
import { icons } from "../../components/icons";
import {
  ResourceInvalidationProvider,
  resourceInvalidationVersion,
  useResourceInvalidationVersions,
  workspaceResourceScope,
} from "../../data/resource-invalidation";
import { configuration } from "../data/agent-fixtures";
import { forget, seen } from "../press-doubles";
import type { DrawnButton } from "../press-doubles";

import { boundary, settle } from "./checkout-upgrade-doubles";

/**
 * An owner's Upgrade, as the setup forms draw it through the plan
 * consequence, in a DOM, in a browser tab and in the desktop app's window.
 * The window opens Checkout in the system browser, so its focus is the only
 * sign that the reader is back, and the plan it reads then decides whether
 * the form's plan gate lifts.
 *
 * The package Button and Expo Router resolve to the press doubles, so the
 * test reads the drawn Upgrade and presses it. `data/billing.ts` and
 * `session/context.tsx` resolve to `checkout-upgrade-doubles.ts`. The hooks
 * belong to this file's own test process.
 */
const pressDoubles = new URL("../press-doubles.ts", import.meta.url).href;
const doubles = new URL("./checkout-upgrade-doubles.ts", import.meta.url).href;
const doubled = ["/src/data/billing.ts", "/src/session/context.tsx"];
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@firna/ui/button" || specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    const resolved = next(specifier, context);
    if (
      context.parentURL !== doubles &&
      doubled.some((path) => resolved.url.endsWith(path))
    )
      return { url: doubles, shortCircuit: true };
    return resolved;
  },
});

afterEach(settle);

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000044",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "free",
  githubInstallationState: "connected",
  version: 1,
};

/** Put the happy-dom window at one address, as a tab or the shell. */
function goTo(address: string): void {
  const { happyDOM } = window as unknown as {
    happyDOM: { setURL: (url: string) => void };
  };
  happyDOM.setURL(address);
}

/** Let every settled request and its follow-up steps run. */
async function settled(): Promise<void> {
  for (let step = 0; step < 10; step += 1) await setImmediate();
}

/** Give the window focus back, as the reader does on their return. */
async function focus(): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new Event("focus"));
    await settled();
  });
}

/** Press one drawn control, and let its write settle. */
async function press(control: DrawnButton): Promise<void> {
  await act(async () => {
    control.onPress?.();
    await settled();
  });
}

/**
 * Draw an owner's Upgrade on the repository step at `address`, inside the
 * invalidation boundary, with a probe that records the workspace's
 * invalidation version after each commit. Answers those versions, the popups
 * the page opened, and the Upgrade as it was last drawn. `configured` is what
 * the page's configuration answer changes.
 */
async function drawUpgrade(
  address: string,
  configured: Partial<Configuration> = { billing: true },
) {
  goTo(address);
  forget();
  const opened: unknown[][] = [];
  window.open = (...given: unknown[]) => {
    opened.push(given);
    return null;
  };
  const { PlanConsequence } = await import("../../components/plan-consequence");
  const { ConfigurationProvider } =
    await import("../../data/configuration-provider");
  const readAnswer = async () => configuration(configured);
  const versions: number[] = [];
  function Probe() {
    const all = useResourceInvalidationVersions();
    versions.push(
      resourceInvalidationVersion(all, [workspaceResourceScope(workspace.id)]),
    );
    return null;
  }
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(
        ResourceInvalidationProvider,
        null,
        createElement(PlanConsequence, {
          canUpgrade: true,
          checkout: { workspace, title: "Choose a repository" },
          testID: "setup-upgrade",
        }),
        createElement(Probe),
      ),
    }),
    {
      wrapper: ({ children }) =>
        createElement(ConfigurationProvider, { readAnswer, children }),
    },
  );
  await act(settled);
  const upgrade = (): DrawnButton => {
    const drawn = seen.buttons
      .filter((button) => button.testID === "setup-upgrade")
      .at(-1);
    assert.ok(drawn, "Upgrade is drawn");
    return drawn;
  };
  return { versions, opened, upgrade };
}

test("in a browser tab, Upgrade carries no glyph and focus reads nothing", async () => {
  const subject = await drawUpgrade("https://app.example.test/acme/-/new");
  assert.equal(subject.upgrade().label, "Upgrade");
  assert.equal(subject.upgrade().icon, undefined);

  await focus();
  assert.equal(boundary.reads, 0);
  assert.equal(subject.versions.at(-1), 0);
});

test("in the desktop app's window, Upgrade opens Checkout in the browser, and the next focus reads the plan until Team", async () => {
  const subject = await drawUpgrade("mokly-app://desktop/acme/-/new");
  assert.equal(subject.upgrade().icon, icons.external);

  // A plain focus reads the workspace again, and no billing.
  await focus();
  assert.equal(boundary.reads, 0);
  assert.equal(subject.versions.at(-1), 1);

  // Upgrade opens Checkout as a popup, which the shell opens in the system
  // browser, so its control comes back to rest.
  boundary.plans = ["team"];
  await press(subject.upgrade());
  assert.equal(boundary.starts, 1);
  assert.deepEqual(subject.opened, [
    [boundary.checkoutUrl, "_blank", "noopener,noreferrer"],
  ]);
  assert.equal(subject.upgrade().label, "Upgrade");
  assert.equal(subject.versions.at(-1), 1);

  // The first focus after Checkout reads billing, and its Team read reads
  // the workspace again, whose plan lifts the form's gate.
  await focus();
  assert.equal(boundary.reads, 1);
  assert.equal(subject.versions.at(-1), 2);
});

// Catches an Upgrade that says it only after a press, and one that stays
// pressable beside the notice.
test("a deployment without billing says before a press that billing opens soon, and Upgrade is disabled", async () => {
  const subject = await drawUpgrade("https://app.example.test/acme/-/new", {
    billing: false,
  });
  screen.getByText("Billing opens soon.");
  assert.equal(subject.upgrade().label, "Upgrade");
  assert.equal(subject.upgrade().disabled, true);
  assert.equal(boundary.starts, 0);
});
