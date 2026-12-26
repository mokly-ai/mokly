export const createdModules = {
  "factories.tsx": `
import React, { forwardRef, memo } from "react";
export function makeWidget() {
  return Widget;
  function Widget({ children }) { return <b>widget{children}</b>; }
}
export function withStatics() {
  function Widget() { if (!new.target) return <b>statics</b>; }
  Widget.create = function () { return this === Widget; };
  return Widget;
}
export function makeMemo() {
  const Item = () => <i>{Item.name}</i>;
  return Object.assign(memo(() => <b>memo</b>), { Item });
}
export const makeField = () =>
  forwardRef((props, ref) => <b ref={ref} data-size={props.size}>field</b>);
export const makeLink = () => forwardRef((props, ref) => <a {...props} ref={ref} />);
export const MakeChained = () => () => function () { return <b>chained</b>; };
export function makeLegacy() {
  function Legacy(props) { this.props = props; this.text = <i>legacy</i>; }
  Legacy.prototype = Object.create(React.Component.prototype);
  Legacy.prototype.constructor = Legacy;
  Legacy.prototype.render = function () { return <b>{this.text}</b>; };
  return Legacy;
}
export function makeCompact() {return()=><b>compact</b>;}
export function makeDefault(undefined) {
  const Default = (function <T>({ text }: { text?: T } = {}) {
    return <b>{Default.name}{text}</b>;
  })<string>;
  const view = (text = "default") => <i>{Default({ text })}</i>;
  return () => view();
}
export const makeLoader = () => async () => <b>loader</b>;
const strict = (value) => new Proxy(value, {
  get(target, key) {
    if (!(key in target)) throw new Error("unknown key");
    return target[key];
  },
});
export const makeRows = () => {
  const rows = [strict({ text: "one" }), strict({ text: "two" })];
  return () => <ul>{rows.map((row) => <li key={row.text}>{row.text}</li>)}</ul>;
};
`,
  "cycle.tsx": `
import { early, First } from "./cycle-read.js";
export function makeEarly() { return () => <b>early</b>; }
export const readEarly = () => early;
function shared() { return <b>shared</b>; }
export function readShared() { return shared; }
export const readFirst = () => First;
`,
  "cycle-read.ts": `
import { makeEarly, readShared } from "./cycle.js";
export const early = makeEarly();
export const First = readShared();
`,
  "aliases.tsx": `
import * as R from "react";
import { createElement as h } from "react";
export const made = [];
export const makeNamed = () => {
  made.push(({ children }) => h("b", null, "named", children));
  return made[0];
};
export const makeSpace = () => {
  made.push(({ children }) => R["createElement"]("b", null, "space", children));
  return made[1];
};
`,
  "components.tsx": `
import { memo } from "react";
import { Slot } from "@radix-ui/react-slot";
import { makeNamed, makeSpace } from "./aliases.js";
import { readEarly, readFirst, readShared } from "./cycle.js";
import * as make from "./factories.js";
export const Widget = make.makeWidget();
export const Statics = make.withStatics();
export const Memo = make.makeMemo();
export const Field = make.makeField();
export const Link = make.makeLink();
export const Chained = make.MakeChained()();
export const Legacy = make.makeLegacy();
export const Rows = make.makeRows();
export const Default = make.makeDefault("shadowed");
export const Loader = make.makeLoader();
export const Early = readEarly();
export const First = readFirst();
export const Late = readShared();
export const Compact = make.makeCompact();
export const Named = makeNamed();
export const Space = makeSpace();
function gone() { return <b>reassigned</b>; }
export const Reassigned = memo(gone);
gone = undefined;
export const { Tab } = { Tab: make.makeWidget() };
export const cached = <Tab>cached</Tab>;
export const named = <Widget />;
export function Button({ asChild, ...props }) {
  const Root = asChild ? Slot : "button";
  return <Root {...props} />;
}
`,
  "script.tsx": `
import { createElement } from "react";
function start() {
  const memo = (read) => read;
  const Theme = memo((key) => localStorage.getItem(key));
  const add = () => document.head.append(document.createElement("style"));
  if (Theme("theme")) add();
  const createElement = (name) => document.createElement(name);
  const load = () => app.useTheme(createElement("link"));
  load();
}
export function Compiled() {
  "use memo";
  function row() { return <b>row</b>; }
  return <p>{String(String(row).includes(".body("))}{row()}</p>;
}
export const Script = () => createElement("script", { dangerouslySetInnerHTML: { __html: "(" + start + ")()" } });
`,
};

export const createdNames = [
  "Widget",
  "Statics",
  "Memo",
  "Field",
  "Chained",
  "Legacy",
  "Rows",
  "Default",
  "Early",
  "Compact",
  "Named",
  "Space",
  "Reassigned",
  "Tab",
];

export const createdScreen = `
import { Children, cloneElement, createRef } from "react";
import { defineScreen } from "@mokly/mokly";
import * as all from "./components.js";
import { made } from "./aliases.js";
import { Compiled, Script } from "./script.js";
const { Button, Field, First, Late, Link, Loader, Memo, Named, Space, Statics, Tab } = all;
const ref = createRef();
const views = {
  all: () => <>${createdNames.map((name) => `<all.${name} />`).join("")}</>,
  identity: () => <p>{[
    new Statics().constructor === Statics,
    Statics.create(),
    Object.keys({ ...Memo }).includes("Item"),
    Memo.Item.name,
    First === Late,
    made.indexOf(Named),
    made.indexOf(Space),
    Loader.constructor.name,
    all.named.type === all.Widget,
  ].join()}</p>,
  filter: () => <p>{Children.toArray([<Tab key="a">s</Tab>, <i key="b" />]).filter((child) => child.type === Tab)}</p>,
  radix: () => <Button asChild className="c"><Link href="/x">go</Link></Button>,
  cached: () => <>{all.cached}{cloneElement(all.cached, {}, "clone")}<Tab>live</Tab></>,
  clone: () => cloneElement(<Field ref={ref} />, { size: "2" }),
  same: () => <><Field ref={ref} size="1" /><Field ref={ref} size="1" /></>,
  script: () => <Script />,
  compiled: () => <Compiled />,
};
export default defineScreen({
  title: "Created", description: "", render: ({ view }) => views[view](),
});
`;
