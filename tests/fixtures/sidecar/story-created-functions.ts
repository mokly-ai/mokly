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
import { early } from "./cycle-read.js";
export function makeEarly() { return () => <b>early</b>; }
export const readEarly = () => early;
`,
  "cycle-read.ts": `
import { makeEarly } from "./cycle.js";
export const early = makeEarly();
`,
  "components.tsx": `
import { memo } from "react";
import { Slot } from "@radix-ui/react-slot";
import { readEarly } from "./cycle.js";
import * as make from "./factories.js";
export const Widget = make.makeWidget();
export const Statics = make.withStatics();
export const Memo = make.makeMemo();
export const Field = make.makeField();
export const Link = make.makeLink();
export const Chained = make.MakeChained()();
export const Legacy = make.makeLegacy();
export const Rows = make.makeRows();
export const Early = readEarly();
function gone() { return <b>reassigned</b>; }
export const Reassigned = memo(gone);
gone = undefined;
export const { Tab } = { Tab: make.makeWidget() };
export function Button({ asChild, ...props }) {
  const Root = asChild ? Slot : "button";
  return <Root {...props} />;
}
`,
  "script.tsx": `
function start() {
  const memo = (read) => read;
  const Theme = memo((key) => localStorage.getItem(key));
  const add = () => document.head.append(document.createElement("style"));
  if (Theme("theme")) add();
}
export const Script = () => <script dangerouslySetInnerHTML={{ __html: "(" + start + ")()" }} />;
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
  "Early",
  "Reassigned",
  "Tab",
];

export const createdScreen = `
import { Children, cloneElement, createRef } from "react";
import { defineScreen } from "@mokly/mokly";
import * as all from "./components.js";
import { Script } from "./script.js";
const { Button, Field, Link, Memo, Statics, Tab } = all;
const ref = createRef();
const views = {
  all: () => <>${createdNames.map((name) => `<all.${name} />`).join("")}</>,
  identity: () => <p>{[
    new Statics().constructor === Statics,
    Statics.create(),
    Object.keys({ ...Memo }).includes("Item"),
    Memo.Item.name,
  ].join()}</p>,
  filter: () => <p>{Children.toArray([<Tab key="a">s</Tab>, <i key="b" />]).filter((child) => child.type === Tab)}</p>,
  radix: () => <Button asChild className="c"><Link href="/x">go</Link></Button>,
  clone: () => cloneElement(<Field ref={ref} />, { size: "2" }),
  same: () => <><Field ref={ref} size="1" /><Field ref={ref} size="1" /></>,
  script: () => <Script />,
};
export default defineScreen({
  title: "Created", description: "", render: ({ view }) => views[view](),
});
`;
