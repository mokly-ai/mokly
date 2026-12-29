/** Story components, and `Plain`, which no stories file names. */
export const parts = `
import { Component, forwardRef, Suspense } from "react";
import { jsx } from "react/jsx-runtime";
import { broken } from "./props.js";
export function Card({ label, icon, children }) {
  return <section title={label}>{icon}{children}</section>;
}
export class Panel extends Component {
  render() { return <section title={this.props.label}>{this.props.children}</section>; }
}
export const Field = forwardRef(function Field({ label }, ref) { return <b>{label}</b>; });
/** Mokly gives no name to a destructured class, so its use renders through a Mokly element. */
const make = () => class extends Component {
  render() { return <b>{this.props.label}</b>; }
};
export const [Made] = [make()];
export function Item({ label }) { return <b>{label}</b>; }
export function Menu({ entry, rows }) { return <nav>{entry.icon}{rows}</nav>; }
export function Guarded({ children }) {
  return <section><Suspense fallback={<i>Inner</i>}>{children}</Suspense></section>;
}
export function Swap({ children }) { return jsx(children.type, broken({}, "title")); }
export function Plain({ label }) { return <u>{label}</u>; }`;

/** Props that throw, that change at each read, or that a proxy gives. */
export const props = `
export function broken(props, name) {
  return Object.defineProperty(props, name, {
    enumerable: true,
    get() { throw new Error("Author error of " + name); },
  });
}
/** React renders the reader again when the thrown promise settles. */
export function suspending(name) {
  let ready = false;
  return Object.defineProperty({}, name, {
    enumerable: true,
    get() {
      if (!ready) throw { then(resolve) { ready = true; resolve(); } };
      return "Ready";
    },
  });
}
/** The error of the first read must reach the author's boundary. */
export function failingOnce(name) {
  let failed = false;
  return Object.defineProperty({}, name, {
    enumerable: true,
    get() {
      if (failed) return "Lost error";
      failed = true;
      throw new Error("Author error of " + name);
    },
  });
}
export function counted(name) {
  let reads = 0;
  return Object.defineProperties({}, {
    [name]: { enumerable: true, get: () => "read-" + ++reads },
    reads: { value: () => reads },
  });
}
/** React freezes the target, and a proxy must give the value of a frozen data property. */
export function proxied(name) {
  let reads = 0;
  return new Proxy({ get [name]() { return ""; } }, {
    get: (target, key) => key === name ? "read-" + ++reads : target[key],
  });
}
export const brokenProxy = () => new Proxy({ label: "" }, {
  get(target, key) { if (key === "label") throw new Error("Author error"); return target[key]; },
});`;

/** Each case renders author props through a story component. */
export const cases = `
import { Suspense } from "react";
import { jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent, defineScreen, MockLink, mockLink } from "@mokly/mokly";
import { Card, Field, Guarded, Item, Made, Menu, Panel, Plain, Swap } from "./parts.js";
import { broken, brokenProxy, counted, failingOnce, proxied, suspending } from "./props.js";

const hidden = defineScreen({ path: "hidden", title: "Hidden", description: "", render: () => null });
export const Badge = defineComponent({
  path: "badge", title: "Badge", description: "",
  propSchema: { type: "object", additionalProperties: false,
    properties: { label: { type: "string" } }, required: ["label"] },
  props: { label: "Saved" }, render: ({ label }) => <b>{label}</b>,
});
const guard = (node) => <Suspense fallback={<i>Outer</i>}>{node}</Suspense>;
/** Mokly reads the props of an element with a ref when the author's code creates it. */
const guardUse = (make) => {
  const Use = () => make();
  return guard(<Use />);
};
/** An element at the top level of a module exists before Mokly knows its stories entry. */
const early = {
  card: jsx(Card, broken({}, "label")),
  panel: jsx(Panel, broken({}, "label")),
  item: jsx(Item, counted("label")),
  field: jsx(Field, { ref: { current: null }, get label() { return "Field"; } }),
};
const span = () => jsx("span", broken({}, "title"));
const linked = () => jsx("span", { get title() { return mockLink(hidden); } });
export const cases = {
  own: () => guard(jsx(Card, broken({}, "label"))),
  ownEarly: () => guard(early.card),
  ownClass: () => guard(jsx(Panel, broken({}, "label"))),
  ownClassEarly: () => guard(early.panel),
  ownOnce: () => guard(jsx(Card, failingOnce("label"))),
  ownRef: () => guardUse(() => jsx(Field, broken({ ref: { current: null } }, "label"))),
  ownMade: () => guard(jsx(Made, broken({}, "label"))),
  ownMadeKeyed: () => guard(jsx(Made, broken({}, "label"), "made")),
  ownProxy: () => guard(jsx(Card, brokenProxy())),
  story: () => guard(<Card>{jsx(Item, broken({}, "label"))}</Card>),
  storyRef: () => guardUse(() => <Card>{jsx(Field, broken({ ref: { current: null } }, "label"))}</Card>),
  html: () => guard(<Card>{span()}</Card>),
  storyOnce: () => guard(<Card>{jsx(Item, failingOnce("label"))}</Card>),
  onceInner: () => guard(<Guarded>{jsx(Item, failingOnce("label"))}</Guarded>),
  onceInnerMade: () => guard(<Guarded>{jsx(Made, failingOnce("label"), "made")}</Guarded>),
  plain: () => guard(<Card>{jsx(Plain, broken({}, "label"))}</Card>),
  proxy: () => guard(<Card>{jsx(Plain, brokenProxy())}</Card>),
  array: () => guard(<Menu entry={{}} rows={["Text", [span()]]} />),
  object: () => guard(<Menu entry={{ icon: span() }} />),
  classContent: () => guard(<Panel>{span()}</Panel>),
  swapped: () => guard(<Swap><span>Text</span></Swap>),
  inner: () => guard(<Guarded>{span()}</Guarded>),
  suspended: () => {
    const [item, plain] = [suspending("label"), suspending("label")];
    return guard(<Card>{jsx(Item, item)}{jsx(Plain, plain)}</Card>);
  },
  /** React also reads the children when it creates the element. */
  later: () => {
    let failing = false;
    const content = jsx("span", {
      get children() { if (failing) throw new Error("Author error"); return "Text"; },
    });
    failing = true;
    return guard(<Card>{content}</Card>);
  },
  uncaught: () => <Card>{span()}</Card>,
  nested: () => <div dangerouslySetInnerHTML={{
    __html: renderToStaticMarkup(guard(<Card>{span()}</Card>)) }} />,
  refs: () => <Card>{early.field}</Card>,
  countItem: () => <Card>{early.item}</Card>,
  countHtml: () => <Card icon={jsx("i", proxied("title"))}>{jsx("span", counted("title"))}</Card>,
  countDeep: () => <Menu entry={{ icon: jsx("i", counted("title")) }} rows={[[jsx(Plain, counted("label"))]]} />,
  countReads: () => {
    const [html, item, made] = [counted("title"), counted("label"), counted("label")];
    const shared = jsx("span", html);
    const Reads = () => <i>{[html, item, made].map(({ reads }) => reads()).join()}</i>;
    return <><Card icon={shared}>{shared}{jsx(Item, item)}</Card>{jsx(Made, made)}<Reads /></>;
  },
  countShared: () => {
    const shared = jsx("span", { title: "Shared", key: "one" });
    return <><Card>{shared}</Card><Panel>{shared}</Panel></>;
  },
  link: () => guard(<Card><MockLink to={hidden}>Hidden</MockLink></Card>),
  linkInGetter: () => guard(<Card>{linked()}</Card>),
  props: () => guard(<Card><Badge.Component label={3} /></Card>),
  propsInner: () => <Guarded><Badge.Component label={3} /></Guarded>,
  instance: () => guard(<Card><Badge.Component label="Ready" moklyInstance="Bad id" /></Card>),
  nestedLink: () => <div dangerouslySetInnerHTML={{
    __html: renderToStaticMarkup(guard(<Card><MockLink to={hidden}>Hidden</MockLink></Card>)) }} />,
};`;
