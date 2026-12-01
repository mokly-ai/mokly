export const identityNames = [
  "Declared",
  "Arrow",
  "Default",
  "Renamed",
  "Memo",
  "Forward",
  "Nested",
  "ClassView",
  "Hoc",
  "Compound",
  "Item",
  "Self",
  "Base",
  "Sub",
  "Cycle",
];

export const factoryNames = [
  "MutableLet",
  "MutableVar",
  "Asserted",
  "AssertedForward",
  "AssertedClass",
  "Reassigned",
  "AssignedLiteral",
  "SavedLiteral",
  "AssertedDefault",
];

export const assertedDefault = `
import React from "react";
export default <React.FC>(() => React.createElement("b", null, "asserted default"));
`;

export const identityComponents = `
import React, { forwardRef, memo } from "react";
const captured = Declared;
export function Declared() { return <b>declaration</b>; }
Declared.displayName = "Original";
Declared.late = 4;
export const Arrow = () => <b>arrow</b>;
export default function () { return <b>default</b>; }
function lower() { return <b>alias</b>; }
export { lower as Renamed };
export const Memo = memo(() => <b>memo</b>);
export const Forward = forwardRef((props, ref) => <b>forward</b>);
export const Nested = memo(forwardRef(function Inner(props, ref) {
  return <b>nested</b>;
}));
export class ClassView extends React.Component {
  static count = 1;
  render() {
    return <b data-self={String(this.constructor === ClassView)}>{ClassView.count}</b>;
  }
}
function makeView(text) { return () => <b>{text}</b>; }
export const Hoc = makeView("hoc");
export let MutableLet = makeView("let");
export var MutableVar = makeView("var");
export const Asserted = ((makeView("asserted") as React.FC) satisfies React.FC)!;
export const AssertedForward = forwardRef((() => <b>asserted forward</b>) as React.ForwardRefRenderFunction<unknown>) as React.FC;
export const AssertedClass = (class extends React.Component {
  render() { return <b>asserted class</b>; }
}) satisfies typeof React.Component;
export let Reassigned;
Reassigned = makeView("reassigned");
export let AssignedLiteral;
AssignedLiteral = (() => <b>assigned literal</b>) satisfies React.FC;
export let ActiveLiteral = () => <b>saved literal</b>;
export const SavedLiteral = ActiveLiteral;
ActiveLiteral = () => <b>replacement literal</b>;
function Root({ children }) { return <div>{children}</div>; }
export function Item() { return <b>item</b>; }
export const Compound = Object.assign(Root, { Item });
export const Self = function Local({ children }) {
  return <b>{String((<Local />).type === Local)}{children}</b>;
};
export class Base extends React.Component {
  label() { return "base"; }
  render() { return <b>{this.label()}</b>; }
}
export class Sub extends Base {
  label() { return "sub:" + super.label(); }
}
export const Constant = 19;
export const Record = Object.freeze({ number: 2 });
export function Helper(first, second = 2) { return [this.tag, first * second, arguments.length]; }
export class Utility {
  constructor(value) { this.value = value; }
  render() { return this.value; }
}
export function localChecks() {
  const Alias = lower;
  return [
    captured === Declared, (<Declared />).type === Declared,
    (<Arrow />).type === Arrow, (<Alias />).type === lower,
    (<Memo />).type === Memo, (<Forward />).type === Forward,
    (<Nested />).type === Nested, (<ClassView />).type === ClassView,
    (<Hoc />).type === Hoc, Compound === Root, Compound.Item === Item,
    Base.prototype.label.call({}) === "base",
  ];
}

function makeConstructor() {
  function Original(value) {
    this.value = value;
    this.direct = new.target === Original;
  }
  Original.prototype.read = function () { return this.value; };
  return Original;
}
const Constructed = makeConstructor();

function boundClass() {
  class Original {
    constructor(value) { this.value = value; this.direct = new.target === Original; }
  }
  return Original.bind(null, "bound");
}
const Bound = boundClass();

const staticKey = Symbol("factory static");
const receivers = new WeakMap();
const LegacyClass = (function () {
  function Legacy(value = "legacy") {
    if (!(this instanceof Legacy)) throw new TypeError("invalid receiver");
    this.value = value;
    this.target = new.target;
    this.direct = new.target === Legacy;
  }
  Object.defineProperty(Legacy, "Item", { value: "item" });
  Legacy[staticKey] = "symbol";
  receivers.set(Legacy, "original receiver");
  Object.defineProperty(Legacy, "Receiver", { get() { return receivers.get(this); } });
  return Legacy;
})();
class Derived extends LegacyClass {
  read() { return this.value; }
}
receivers.set(Derived, "derived receiver");

const CountArgs = (() => function () { return arguments.length; })();

function constructValue(construct) {
  try { return construct(); } catch (error) { return error.message; }
}
export function factoryChecks() {
  const direct = new Constructed("method");
  const derived = new Derived("derived");
  const statics = Object.getOwnPropertyDescriptors(LegacyClass);
  return {
    "data-factory": [
      direct.direct,
      direct.read?.() ?? "missing method",
      derived.target === Derived && derived instanceof LegacyClass && derived.read?.(),
      constructValue(() => { const value = new Bound(); return value.direct && value.value; }),
      constructValue(() => { const value = new LegacyClass(); return value.direct && value.value; }),
      CountArgs(),
      statics.Item?.value ?? "missing static",
      statics[staticKey]?.value ?? "missing symbol",
    ].join(","),
    "data-factory-identity": [
      constructValue(() => new Bound() instanceof Bound),
      LegacyClass.Receiver ?? "missing receiver",
      Derived.Receiver ?? "missing derived receiver",
      direct.constructor === Constructed,
    ].join(","),
  };
}
`;

export const identityScreen = `
import { Children } from "react";
import { defineScreen } from "@mokly/mokly";
import { ${[...identityNames, ...factoryNames].join(", ")} } from "./barrel.js";
import * as secondImport from "./barrel.js";
import { Constant, Record, Helper, Utility, factoryChecks, localChecks } from "./components.js";
import { seesSame } from "./cycle.js";
const factoryTypes = new Set([${factoryNames.join(", ")}]);
function KeepFactories({ children }) {
  return <section>{Children.toArray(children).filter((child) => factoryTypes.has(child.type))}</section>;
}
export default defineScreen({
  title: "Identity", description: "", relatedDocs: [],
  render() {
    const shared = [${identityNames
      .map(
        (name) =>
          `(<${name} />).type === ${name} && secondImport.${name} === ${name}`,
      )
      .join(", ")}];
    Declared.displayName = "Changed";
    secondImport.Declared.late += 1;
    ClassView.count += 1;
    const ordinary = new Utility(8);
    return <main data-identity={String([...localChecks(), ...shared, seesSame()].every(Boolean))}
      data-statics={[secondImport.Declared.displayName, Declared.late, secondImport.ClassView.count].join(",")}
      {...factoryChecks()}
      data-utility={[Constant, Record.number, ordinary instanceof Utility, ordinary.render(), Helper.length, Helper.call({ tag: "tag" }, 3).join(":")].join(",")}>
      ${identityNames.map((name) => `<${name} />`).join("\n")}
      <KeepFactories>${factoryNames.map((name) => `<${name} />`).join("\n")}</KeepFactories>
    </main>;
  },
});
`;

export const factoryClassComponents = `
import React from "react";
let original;
function makeBase() {
  class Original extends React.Component {
    static count = 3;
    label() { return "base"; }
    render() { return <b>{this.label()}:{this.constructor.count}</b>; }
  }
  original = Original;
  return Original;
}
export const FactoryBase = makeBase();
function withLabel(Base) {
  return class extends Base {
    label() { return "sub:" + super.label(); }
  };
}
export class FactorySubclass extends withLabel(FactoryBase) {}
export function classBindingChecks() {
  return [FactoryBase !== original, new original({}) instanceof FactoryBase].join(",");
}
`;

export const factoryClassScreen = `
import { defineScreen } from "@mokly/mokly";
import { FactoryBase, FactorySubclass, classBindingChecks } from "./components.js";
export default defineScreen({
  title: "Factory class", description: "", relatedDocs: [],
  render({ derived }) {
    return derived
      ? <FactorySubclass />
      : <section data-class-identity={classBindingChecks()}><FactoryBase /></section>;
  },
});
`;
