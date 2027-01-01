/**
 * A `MockLink asChild` control in a live frame of Browse, under the live link
 * rules: the live runtime renders each control as the static build adapts it.
 * The test compares each control of a table of child kinds in a live frame
 * with the same control in the static document.
 */

import { expect, type Locator } from "@playwright/test";

import { ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS } from "../helpers/fixture_timing.js";

import { test } from "./browser_test.js";
import { serveCatalogue } from "./catalogue_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";
import { inFrame, LIVE_SANDBOX, untilLive } from "./frame_address.js";
import { canvasFrame } from "./workspace_actions.js";

const KINDS = [
  "native",
  "function",
  "forward-ref",
  "memo",
  "class",
  "provider",
  "consumer",
  "strict",
  "fragment",
  "chain",
  "role-div",
  "span",
  "disabled",
  "busy",
  "state",
];

let controls: Awaited<ReturnType<typeof serveCatalogue>>;

test.beforeAll(async () => {
  test.setTimeout(ISOLATED_CATALOGUE_SETUP_TIMEOUT_MS);
  controls = await serveCatalogue({
    "specs/index.mockup.tsx": `import React, {Component, StrictMode, Suspense, createContext, forwardRef, lazy, memo, useEffect, useState} from "react";
import {defineScreen, MockLink} from "@mokly/mokly";
const Tone = createContext("plain");
function Plain(props) { return <button className={"plain " + props.tone} data-testid={props.id} type="submit" name="go" value="1">{props.label}</button>; }
const Ref = forwardRef(function Ref(props, ref) { return <div ref={ref} role="button" tabIndex={0} data-testid={props.id} style={{width: 120}}><b>{props.label}</b></div>; });
const Memo = memo(function Memo(props) { return <span data-testid={props.id} aria-label="Memo label">{props.label}</span>; });
class Classic extends Component { static defaultProps = {label: "Class"}; render() { return <a data-testid={this.props.id} className="classic">{this.props.label}</a>; } }
function Provided(props) { return <Tone.Provider value="loud"><Tone.Consumer>{(tone) => <Plain {...props} tone={tone}/>}</Tone.Consumer></Tone.Provider>; }
function Consumed(props) { return <Tone.Consumer>{(tone) => <button data-testid={props.id} data-tone={tone}>{props.label}</button>}</Tone.Consumer>; }
function Strict(props) { return <StrictMode><button data-testid={props.id}>{props.label}</button></StrictMode>; }
function Fragmented(props) { return <>{null}<button data-testid={props.id}>{props.label}</button>{false}</>; }
const Chain = memo(forwardRef(function Chain(props, ref) { return <Plain {...props} tone="chain"/>; }));
const Lazy = lazy(() => Promise.resolve({default: Plain}));
function Pair(props) { return [<span key="one" data-testid={props.id}>One</span>, <span key="two">Two</span>]; }
function Disabled(props) { return <button data-testid={props.id} disabled>{props.label}</button>; }
function Busy(props) { return <div role="button" aria-busy="true" data-testid={props.id}>{props.label}</div>; }
function Stateful(props) {
  const [id] = useState(() => String(Math.random()));
  useEffect(() => { window.__mounts = (window.__mounts || 0) + 1; }, []);
  return <button data-testid={props.id} data-id={id}>{props.label}</button>;
}
function Controls() {
  const [tick, setTick] = useState(0);
  useEffect(() => { const timer = setTimeout(() => setTick(1), 300); return () => clearTimeout(timer); }, []);
  return <main data-tick={tick}>
    <MockLink asChild to="details"><button data-testid="native" className="native">Native</button></MockLink>
    <MockLink asChild to="details"><Plain id="function" label="Function"/></MockLink>
    <MockLink asChild to="details"><Ref id="forward-ref" label="Forward ref"/></MockLink>
    <MockLink asChild to="details" fragment="section"><Memo id="memo" label="Memo"/></MockLink>
    <MockLink asChild to="details"><Classic id="class"/></MockLink>
    <MockLink asChild to="details"><Provided id="provider" label="Provider"/></MockLink>
    <MockLink asChild to="details"><Consumed id="consumer" label="Consumer"/></MockLink>
    <MockLink asChild to="details"><Strict id="strict" label="Strict"/></MockLink>
    <MockLink asChild to="details"><Fragmented id="fragment" label="Fragment"/></MockLink>
    <MockLink asChild to="details"><Chain id="chain" label="Chain"/></MockLink>
    <MockLink asChild to="details"><div role="button" tabIndex={0} data-testid="role-div">Row</div></MockLink>
    <MockLink asChild to="details"><span data-testid="span" title="Span">Span</span></MockLink>
    <MockLink asChild to="details"><Disabled id="disabled" label="Disabled"/></MockLink>
    <MockLink asChild to="details"><Busy id="busy" label="Busy"/></MockLink>
    {tick > 0 && <MockLink asChild to="details"><Suspense fallback={null}><Lazy id="lazy" label="Function"/></Suspense></MockLink>}
    {tick > 0 && <MockLink asChild to="details"><Pair id="pair"/></MockLink>}
    <MockLink asChild to="details"><Stateful id="state" label={"State " + tick}/></MockLink>
  </main>; }
const metadata = {description: "Live link controls"};
export const home = defineScreen({...metadata, path: "home", title: "Home", props: {}, render: () => <Controls/>});
export const details = defineScreen({...metadata, path: "details", title: "Details", props: {}, render: () => <main id="section">Details</main>});`,
  });
});
test.afterAll(async () => {
  await controls?.close();
});

/**
 * The tag, the attributes, and the content of each control, by its id. A
 * style compares as the browser reads it, because React writes its own
 * spelling of the same declarations.
 */
function shapes(root: Locator, kinds = KINDS) {
  return root.evaluate((body, kinds) => {
    const shape = (element: Element): unknown => ({
      tag: element.localName,
      attributes: [...element.attributes]
        .map(({ name, value }) =>
          name === "style"
            ? `style=${(element as HTMLElement).style.cssText}`
            : `${name}=${value}`,
        )
        .filter(
          (entry) =>
            !/^(data-mokly-link|data-mokly-target|data-mokly-frame-probe-link|data-id)=/u.test(
              entry,
            ),
        )
        .sort(),
      children: [...element.childNodes]
        .filter(
          (node) =>
            node.nodeType === Node.ELEMENT_NODE ||
            (node.nodeType === Node.TEXT_NODE && node.textContent!.trim()),
        )
        .map((node) =>
          node instanceof Element ? shape(node) : node.textContent!.trim(),
        ),
    });
    return Object.fromEntries(
      kinds.map((id) => {
        const element = body.querySelector(`[data-testid="${id}"]`);
        return [id, element && shape(element)];
      }),
    );
  }, kinds);
}

test("a live frame renders each asChild control as the static build adapts it", async ({
  page,
  allowBrowserError,
}) => {
  documentFavicon(allowBrowserError, controls.url);
  await page.goto(
    `${controls.url}/static/mokly-generated/home/index.mobile.html`,
  );
  const expected = await shapes(page.locator("body"));
  for (const id of KINDS) expect(expected[id], id).toBeTruthy();

  await page.goto(`${controls.url}/view/home/`);
  const element = page.locator(canvasFrame("mobile"));
  await expect(element).toHaveAttribute("sandbox", LIVE_SANDBOX);
  await untilLive(element);
  const frame = page.frameLocator(canvasFrame("mobile"));
  await expect(frame.locator("main")).toHaveAttribute("data-tick", "1");
  await expect(frame.getByTestId("state")).toHaveText("State 1");
  expect(await shapes(frame.locator("body"))).toEqual({
    ...expected,
    state: {
      ...(expected["state"] as object),
      children: ["State 1"],
    },
  });
  // A lazy control shows only after a state change, as the static build
  // renders no lazy component.
  await expect(frame.getByTestId("lazy")).toHaveText("Function");
  expect((await shapes(frame.locator("body"), ["lazy"]))["lazy"]).toEqual(
    JSON.parse(
      JSON.stringify(expected["function"]).replace(
        "data-testid=function",
        "data-testid=lazy",
      ),
    ),
  );
  // An output with no one native root, which fails the static build, keeps
  // the whole output in one anchor.
  const holder = frame.locator("a:has(> span[inert] [data-testid=pair])");
  await expect(holder).toHaveAttribute("href", "../details/index.mobile.html");
  await expect(holder).toHaveText("OneTwo");
  // Each adapted type keeps its identity, so a render again keeps state.
  expect(
    await inFrame(
      element,
      () => (window as { __mounts?: number }).__mounts,
      undefined,
    ),
  ).toBe(1);
  await frame.getByTestId("chain").click();
  await expect(page).toHaveURL(/\/view\/details\/$/);
});
