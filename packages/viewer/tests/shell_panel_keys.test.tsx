import assert from "node:assert/strict";
import { test } from "node:test";

import type { PanelStripTab } from "@mokly/ui/panel-tabs";

import type { ViewerTheme } from "../src/host/types.js";
import { AppearanceSelect } from "../src/shell/appearance.js";
import { EntryRightPanel } from "../src/shell/right_panel.js";
import { panelTabActions } from "../src/shell/store_panel_tab.js";
import type { ShellSheet } from "../src/shell/store_state.js";

import { commandStore, commandView, press } from "./shell_command_fixture.js";

test("b, i and g choose only offered tabs and use the controlled tab callback", (t) => {
  const show = commandView(t);
  const chosen: PanelStripTab[] = [];
  const sheets: (ShellSheet | undefined)[] = [];
  const store = commandStore({
    ...panelTabActions(() => {}, {
      named: "inspect",
      onChange: (tab) => chosen.push(tab),
    }),
    setSheet: (sheet) => sheets.push(sheet),
  });
  assert.equal(press("b"), false, "an entry has no panel on the home view");
  show(<EntryRightPanel browse="Entry" />, store);
  assert.equal(press("i"), false, "no Inspect tab");
  assert.equal(press("g"), false, "no Changes tab");
  assert.equal(press("b"), true);
  show(<EntryRightPanel browse="Entry" changes="Review" />, store);
  assert.equal(press("g"), true);

  const uncontrolled = commandStore({
    choosePanelTab: (tab) => chosen.push(tab),
    setSheet: (sheet) => sheets.push(sheet),
  });
  show(<EntryRightPanel browse="Entry" inspect="Layers" />, uncontrolled);
  assert.equal(press("i"), true);
  assert.equal(press("b", { repeat: true }), false);
  assert.deepEqual(chosen, ["browse", "changes", "inspect"]);
  assert.deepEqual(sheets, []);
});

test("t cycles the ready standalone Appearance control and does nothing without it", (t) => {
  const show = commandView(t);
  const themes: ViewerTheme[] = [];
  const onChange = (theme: ViewerTheme) => themes.push(theme);
  assert.equal(
    press("t"),
    false,
    "an embedded shell has no Appearance control",
  );
  show(<AppearanceSelect onChange={onChange} ready={false} theme="auto" />);
  assert.equal(press("t"), false);
  for (const theme of ["auto", "light", "dark"] as const) {
    show(<AppearanceSelect onChange={onChange} ready theme={theme} />);
    assert.equal(press("t"), true);
  }
  assert.deepEqual(themes, ["light", "dark", "auto"]);
});
