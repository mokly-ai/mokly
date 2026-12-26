import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { fireEvent, within } from "@testing-library/react";

import type { ViewerHostKey } from "@mokly/viewer";

import { assertSameElement } from "../../../tests/helpers/dom_assertions.js";

import { agentTab, HOME, renderHostedViewer, tab } from "./host_tab_fixture.js";
import { press } from "./shell_command_fixture.js";

const defaultSelection = { screenPath: HOME };

test("host keys take their matching keydown inside the viewer and use the latest callback", async (t) => {
  const ran: string[] = [];
  const hostKey: ViewerHostKey = {
    id: "project",
    key: "a",
    label: "Project action",
    run: () => ran.push("original"),
  };
  const slots = {
    topBarStart: (
      <div aria-label="Project filter" contentEditable role="textbox" />
    ),
  };
  const viewer = await renderHostedViewer(
    t,
    { defaultSelection, hostKeys: [hostKey], slots },
    "full",
  );
  const browse = tab(viewer.container, "Browse");
  const field = within(viewer.container).getByRole("textbox", {
    name: "Project filter",
  });
  const stroke = { code: "KeyA" };
  assert.equal(press("a", stroke), false);
  assert.equal(press("a", stroke, field), false);
  assert.equal(press("a", { ...stroke, altKey: true }, browse), false);
  assert.equal(press("a", { ...stroke, ctrlKey: true }, browse), false);
  assert.equal(press("a", { ...stroke, isComposing: true }, browse), false);
  assert.equal(press("a", { ...stroke, repeat: true }, browse), false);
  browse.addEventListener("keydown", (event) => event.preventDefault(), {
    once: true,
  });
  press("a", stroke, browse);
  assert.equal(ran.length, 0);

  assert.equal(press("ф", stroke, browse), true);
  await viewer.rerender({
    defaultSelection,
    hostKeys: [{ ...hostKey, key: "Shift+a", run: () => ran.push("new") }],
    slots,
  });
  assert.equal(press("a", stroke, browse), false);
  assert.equal(press("A", { ...stroke, shiftKey: true }, browse), true);
  await viewer.rerender({ defaultSelection, slots });
  assert.equal(press("A", { ...stroke, shiftKey: true }, browse), false);
  assert.deepEqual(ran, ["original", "new"]);
});

test("a host tab key keeps its default where the viewer has no tab to open", async (t) => {
  const run = t.mock.fn();
  const hostKeys = [
    { id: "agent", key: "a", label: "Agent", tab: "agent", run },
  ];
  const slots = { hostTabs: [agentTab] };
  const selection = {
    ...defaultSelection,
    colorScheme: "light",
    search: "",
    tags: [],
    view: "all",
    viewport: "desktop",
  } as const;
  const props = { hostKeys, onSelectionChange() {} };
  const viewer = await renderHostedViewer(
    t,
    { ...props, selection: { ...selection, screenPath: null }, slots },
    "full",
  );
  const main = within(viewer.container).getByRole("main");
  const stroke = { code: "KeyA" };

  assert.equal(press("a", stroke, main), false);
  assert.equal(run.mock.callCount(), 0);
  const sheetKey = { ctrlKey: true, shiftKey: true };
  press("?", sheetKey, main);
  const dialog = within(viewer.container).getByRole("dialog", {
    name: "Keyboard shortcuts",
  });
  const project = within(dialog).getByRole("region", { name: "Project" });
  assert.equal(within(project).getByText("Agent").textContent, "Agent");
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

  await viewer.rerender({ ...props, selection, slots });
  assert.equal(press("a", stroke, tab(viewer.container, "Browse")), true);
  assert.equal(run.mock.callCount(), 1);

  await viewer.rerender({ ...props, selection });
  assert.equal(press("a", stroke, tab(viewer.container, "Browse")), false);
  assert.equal(run.mock.callCount(), 1);
});

function setNodeEnv(t: TestContext, mode: string): void {
  const original = process.env.NODE_ENV;
  process.env.NODE_ENV = mode;
  t.after(() => {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  });
}

test("in development each excluded host key warns once, and the first binding wins", async (t) => {
  setNodeEnv(t, "development");
  const warn = t.mock.method(console, "warn", () => undefined);
  const ran: string[] = [];
  const binding = (id: string, key: string, label = id): ViewerHostKey => ({
    id,
    key,
    label,
    run: () => ran.push(label),
  });
  const repeated = binding("third", "a");
  const hostKeys = [
    binding("first", "a"),
    binding("tab", "g"),
    binding("zoom", "="),
    binding("first-child", "Enter"),
    binding("get-help", "Shift+?"),
    binding("search", "Ctrl+k"),
    binding("first", "q", "Duplicate ID"),
    repeated,
    { ...repeated },
    { ...repeated },
    binding("invalid", "Ctrl+Mod+w"),
    binding("uppercase", "W"),
    binding("appearance", "t"),
    binding("chord", "Ctrl+/"),
    binding("chord-alias", "Mod+Shift+/"),
  ];
  const viewer = await renderHostedViewer(t, { defaultSelection, hostKeys });
  await viewer.rerender({
    defaultSelection,
    hostKeys: hostKeys.map((key) => ({ ...key })),
  });
  assert.deepEqual(
    warn.mock.calls.map(({ arguments: args }) => args),
    [
      ["tab", 'the shell uses "g"'],
      ["zoom", 'the shell uses "="'],
      ["first-child", 'the shell uses "Enter"'],
      ["get-help", 'the shell uses "Shift+?"'],
      ["search", 'the shell uses "Ctrl+k"'],
      ["first", "an earlier host key has this id"],
      ["third", 'an earlier host key uses "a"'],
      ["third", "an earlier host key has this id"],
      ["third", "an earlier host key has this id"],
      ["invalid", '"Ctrl+Mod+w" is not a key name'],
      ["uppercase", '"W" is not a key name'],
      ["chord-alias", 'an earlier host key uses "Mod+Shift+/"'],
    ].map(([id, reason]) => [
      `Mokly viewer: the host key "${id}" is left out, because ${reason}.`,
    ]),
  );
  const browse = tab(viewer.container, "Browse");
  assert.equal(press("q", { code: "KeyQ" }, browse), false);
  assert.equal(press("a", { code: "KeyA" }, browse), true);
  assert.equal(press("t", { code: "KeyT" }, browse), true);
  assert.equal(press("/", { code: "Slash", ctrlKey: true }, browse), true);
  assert.equal(press("i", { code: "KeyI" }, browse), true);
  assert.equal(
    tab(viewer.container, "Inspect").getAttribute("aria-selected"),
    "true",
  );
  assert.deepEqual(ran, ["first", "appearance", "chord"]);
});

test("a production viewer leaves out an invalid host key without a warning", async (t) => {
  setNodeEnv(t, "production");
  const warn = t.mock.method(console, "warn", () => undefined);
  const run = t.mock.fn();
  const viewer = await renderHostedViewer(t, {
    defaultSelection,
    hostKeys: [
      { id: "wrong", key: "Alt+a", label: "Wrong key", run },
      { id: "valid", key: "a", label: "Project action", run },
    ],
  });
  press("a", { altKey: true, code: "KeyA" }, tab(viewer.container, "Browse"));
  assert.equal(
    press("a", { code: "KeyA" }, tab(viewer.container, "Browse")),
    true,
  );
  assert.equal(run.mock.callCount(), 1);
  assert.deepEqual(warn.mock.calls, []);
  const project = within(openSheet(viewer.container)).getByRole("region", {
    name: "Project",
  });
  assert.deepEqual(
    Array.from(project.querySelectorAll("dt"), (cell) => cell.textContent),
    ["Project action"],
  );
  await viewer.rerender({ defaultSelection, hostKeys: [] });
  const dialog = within(viewer.container).getByRole("dialog", {
    name: "Keyboard shortcuts",
  });
  assertSameElement(
    within(dialog).queryByRole("region", { name: "Project" }),
    null,
  );
});

function openSheet(container: HTMLElement) {
  press("?", { ctrlKey: true, shiftKey: true }, tab(container, "Browse"));
  return within(container).getByRole("dialog", { name: "Keyboard shortcuts" });
}

test("the key sheet lists only accepted host keys in Project, in the host's order", async (t) => {
  const run = t.mock.fn();
  const viewer = await renderHostedViewer(t, {
    defaultSelection,
    hostKeys: [
      { id: "later", key: "t", label: "Show timeline", run },
      { id: "first", key: "b", label: "Replace Browse", run },
      { id: "search", key: "a", label: "Find project", run },
    ],
  });
  const dialog = openSheet(viewer.container);
  const groups = within(dialog).getAllByRole("region");
  const project = within(dialog).getByRole("region", { name: "Project" });
  assertSameElement(groups.at(-1), project);
  assert.deepEqual(
    Array.from(project.querySelectorAll("dt, dd"), (cell) => cell.textContent),
    ["Show timeline", "T", "Find project", "A"],
  );
  assert.equal(press("a", { code: "KeyA" }, dialog), false);
  assert.equal(run.mock.callCount(), 0);
});

test("a host tab names all its keys and shows the first key in its hint", async (t) => {
  const run = t.mock.fn();
  const viewer = await renderHostedViewer(
    t,
    {
      defaultSelection,
      hostKeys: [
        { id: "agent", key: "Shift+a", label: "Open agent", tab: "agent", run },
        { id: "plus", key: "Ctrl++", label: "Add an agent", tab: "agent", run },
      ],
      slots: {
        hostTabs: [agentTab, { ...agentTab, id: "notes", label: "Notes" }],
      },
    },
    "full",
  );
  const agent = tab(viewer.container, "Agent");
  assert.equal(agent.getAttribute("aria-keyshortcuts"), "Shift+A Control+Plus");
  assert.equal(
    tab(viewer.container, "Notes").hasAttribute("aria-keyshortcuts"),
    false,
  );
  fireEvent.pointerEnter(agent, { pointerType: "mouse" });
  const hint = viewer.container.querySelector(".mbk-key-tip");
  assert.deepEqual(
    [...(hint?.querySelectorAll("kbd kbd") ?? [])].map(
      (cap) => cap.textContent,
    ),
    ["Shift", "A"],
  );
  assert.equal(press("A", { code: "KeyA", shiftKey: true }, agent), true);
  assert.equal(run.mock.callCount(), 1);
  assert.equal(agent.getAttribute("aria-selected"), "false");
});
