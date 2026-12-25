export const contentNames = [
  "Count",
  "ForwardContent",
  "LinkButton",
  "NestedProp",
  "Only",
  "StringCase",
  "Tab",
  "Tabs",
  "TabsClone",
  "TabsRecreate",
  "Twice",
  "FieldTab",
  "MethodTab",
  "ShadowTab",
  "InheritedTab",
  "AccessorTab",
  "LockedTab",
  "AssignedTab",
  "WillMountTab",
  "BoundTab",
  "WrappedTab",
];

export const contentTypeFiles = {
  "first.tsx":
    'import { forwardRef } from "react"; export default forwardRef(() => <i>Same</i>);',
  "second.tsx":
    'import { forwardRef } from "react"; export default forwardRef(() => <i>Same</i>);',
  "named-first.tsx":
    'import { memo } from "react"; export default memo(function NamedFirst() { return <i>Same</i>; });',
  "named-second.tsx":
    'import { memo } from "react"; export default memo(function NamedSecond() { return <i>Same</i>; });',
  "Panel.stories.tsx":
    'import Panel from "./first.js"; export default { component: Panel }; export const Primary = {};',
};

export const contentComponents = `
import React, { forwardRef, memo } from "react";
import { Slot } from "@radix-ui/react-slot";
import { AccessorBase, InstalledBase, LockedBase } from "./installed/base.js";
export function LinkButton({ children }) {
  return <Slot className="trigger" data-injected="true">{children}</Slot>;
}
export function Count({ children }) {
  return <div data-count={React.Children.toArray(children).length}>{children}</div>;
}
export const ForwardFirst = forwardRef(() => <i>Same</i>);
export const ForwardSecond = forwardRef(() => <i>Same</i>);
export const MemoFirst = memo(() => <i>Same</i>);
export const MemoSecond = memo(() => <i>Same</i>);
export function StringCase({ children }) {
  return <output data-is-string={String(typeof children === "string")}>{children}</output>;
}
export function Only({ children }) {
  return <div>{React.Children.only(children)}</div>;
}
export function NestedProp({ item }) {
  if (item instanceof Map) return <aside>{item.get("label")}{item.get("icon")}</aside>;
  return <aside data-self={String(item.self === item)}>{item.label}{item.icon}</aside>;
}
export class IconList extends Array {
  first() { return this[0]; }
}
export function ArraySubclass({ items }) { return <aside>{items.first()}</aside>; }
export function Tab({ label, children, selected }) {
  return <article data-selected={selected}>{label}{children}</article>;
}
export function Tabs({ children }) {
  return <section>{React.Children.toArray(children).filter((child) => child.type === Tab)}</section>;
}
export class FieldTab extends React.Component {
  render = () => <b>Field tab</b>;
}
export class MethodTab extends React.Component {
  render() { return <b>Base tab</b>; }
}
export class ShadowTab extends MethodTab {
  render = () => <b>Shadow tab</b>;
}
export class InheritedTab extends InstalledBase {}
export class AccessorTab extends AccessorBase {}
export class LockedTab extends LockedBase {}
export class AssignedTab extends React.Component {
  constructor(props) {
    super(props);
    this.render = () => <b>{this.props.children}</b>;
  }
  render() { return <b>Replaced</b>; }
}
export class WillMountTab extends React.Component {
  UNSAFE_componentWillMount() { this.render = () => <b>Will mount</b>; }
  render() { return <b>Replaced</b>; }
}
export class BoundTab extends React.Component {
  constructor(props) {
    super(props);
    this.render = this.render.bind(this);
  }
  render() { return <b>{this.props.children}</b>; }
}
export class WrappedTab extends React.Component {
  constructor(props) {
    super(props);
    const { render } = this;
    this.render = () => <section>{render()}</section>;
  }
  render = () => <b>{this.props.children}</b>;
}
export function FieldTabs({ children }) {
  return <section>{React.Children.toArray(children).filter((child) => child.type === FieldTab)}</section>;
}
export function ParentFilter({ children }) {
  return <section>{React.Children.toArray(children).filter((child) => child.type === Tab)}</section>;
}
export function TabsClone({ children }) {
  return <section>{React.Children.map(children, (child) => child.type === Tab
    ? React.cloneElement(child, { selected: "injected", label: "Injected" }) : null)}</section>;
}
export function TabsRecreate({ children }) {
  const child = React.Children.only(children);
  return <section><Tab {...child.props} selected="recreated" /></section>;
}
export function Twice({ children }) {
  return <div><section>{children}</section><aside>{children}</aside></div>;
}
export function ForwardContent({ children }) {
  return <Only>{children}</Only>;
}
`;

export const contentScreen = `
import { defineScreen } from "@mokly/mokly";
import { Slottable as Installed } from "@radix-ui/react-slot";
import { ${[...contentNames, "ParentFilter", "IconList", "ArraySubclass", "FieldTabs", "ForwardFirst", "ForwardSecond", "MemoFirst", "MemoSecond"].join(", ")} } from "./content.js";
import DefaultFirst from "./first.js";
import DefaultSecond from "./second.js";
import NamedFirst from "./named-first.js";
import NamedSecond from "./named-second.js";
const suppliedTypes = { ForwardFirst, ForwardSecond, MemoFirst, MemoSecond, DefaultFirst, DefaultSecond, NamedFirst, NamedSecond };
const saved = <Installed><a href="/saved">Saved</a></Installed>;
const cases = {
  installed: () => saved,
  radix: () => <LinkButton><a href="/docs" className="link">Docs</a></LinkButton>,
  array: (label = "Tab") => <Count>{[<i key="a">A</i>, "Text", <Tab key="b" label={label} />]}</Count>,
  lineSeparators: () => <Count><i key={"left\\u2028right"}>Line</i><i key={"left\\u2029right"}>Paragraph</i></Count>,
  text: () => <StringCase>Text</StringCase>,
  only: () => <Only><Tab label="Only" /></Only>,
  content: () => <Tabs><Tab key="a" label="A" /></Tabs>,
  filter: () => <ParentFilter><Tab key="a" label="A" /></ParentFilter>,
  clone: () => <TabsClone><Tab key="a" label="Before"><i>Body</i></Tab></TabsClone>,
  recreate: () => <TabsRecreate><Tab key="b" label="Recreate" /></TabsRecreate>,
  nested: () => <NestedProp item={{ label: "An icon", icon: <i>!</i> }} />,
  cycles: () => {
    const item = { label: "An icon", icon: <i>!</i> };
    item.self = item;
    return <NestedProp item={item} />;
  },
  map: () => <NestedProp item={new Map([["label", "An icon"], ["icon", <i>!</i>]])} />,
  arraySubclass: () => <ArraySubclass items={new IconList(<i>Icon</i>)} />,
  fieldUse: () => <FieldTabs><FieldTab /></FieldTabs>,
  fieldContent: () => <FieldTabs><FieldTab /></FieldTabs>,
  shadow: () => <ShadowTab />,
  inherited: () => {
    const child = <InheritedTab />;
    return <section data-original={String(child.type === InheritedTab)}>{child}</section>;
  },
  accessorRender: () => <AccessorTab />,
  lockedRender: () => <LockedTab />,
  assignedRender: () => <AssignedTab><i>Assigned</i></AssignedTab>,
  willMountRender: () => <WillMountTab />,
  boundRender: () => <BoundTab><i>Bound</i></BoundTab>,
  wrappedRender: () => <WrappedTab><i>Wrapped</i></WrappedTab>,
  repeat: () => <Twice><Tab key="b" label="Twice" /></Twice>,
  forward: () => <ForwardContent><Tab key="a" label="Forward" /></ForwardContent>,
  spread: () => <Tabs><Tab {...{ key: "With spread", label: "Spread" }} /></Tabs>,
  typeSwap: (name) => {
    const Supplied = suppliedTypes[name];
    return <Count><Supplied /></Count>;
  },
  defaultNames: () => <output>{[DefaultFirst, DefaultSecond, NamedFirst, NamedSecond]
    .map((type) => String(Object.hasOwn(type, "name"))).join(",")}</output>,
};
export default defineScreen({
  title: "Content", description: "",
  render({ scenario, label }) { return cases[scenario](label); },
});
`;
