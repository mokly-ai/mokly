export const contentCases = {
  readLabel: [
    '<Read><Tab key="a" label="Before"><i>Text</i></Tab></Read>',
    '<Read><Tab key="a" label="After"><i>Text</i></Tab></Read>',
  ],
  readChild: [
    '<Read><Tab key="a" label="Label"><i>Before</i></Tab></Read>',
    '<Read><Tab key="a" label="Label"><i>After</i></Tab></Read>',
  ],
  bothPane: [
    '<Both><Pane key="a" title="Before">Body</Pane></Both>',
    '<Both><Pane key="a" title="After">Body</Pane></Both>',
  ],
  recreate: [
    '<Recreate><Tab key="a" label="Before" /></Recreate>',
    '<Recreate><Tab key="a" label="After" /></Recreate>',
  ],
  recreateJsx: [
    '<RecreateJsx><Tab key="a" label="Before" /></RecreateJsx>',
    '<RecreateJsx><Tab key="a" label="After" /></RecreateJsx>',
  ],
  recreatePane: [
    '<Recreate><Pane key="a">Before</Pane></Recreate>',
    '<Recreate><Pane key="a">After</Pane></Recreate>',
  ],
} as const;

const names = [
  "Tab",
  "Read",
  "Both",
  "Recreate",
  "RecreateJsx",
  "Placed",
  "Unplaced",
  "Nested",
];

export const contentStories = Object.fromEntries(
  names.map((name) => [
    `${name}.stories.tsx`,
    `import { ${name} } from "./components.js";
     export default { title: "${name}", component: ${name} };
     export const Primary = { render: () => <${name}><i>Own story</i></${name}> };`,
  ]),
);

export function contentComponents(implementation: string) {
  return `import { Children, createElement } from "react";
    export function Tab({ label, children, selected }) {
      return <article data-selected={selected}>{label}{children}</article>;
    }
    export function Pane({ children }) { return <div>{children}</div>; }
    export function Read({ children }) {
      const tab = Children.only(children);
      return <section><strong>{tab.props.label}</strong>{tab.props.children}</section>;
    }
    export function Both({ children }) {
      const items = Children.toArray(children);
      return <section><nav>{items.map(item => <button key={item.key}>{item.props.title}</button>)}</nav>{items}</section>;
    }
    export function Recreate({ children }) {
      const child = Children.only(children);
      return <div>{createElement(child.type, { ...child.props, selected: "yes" })}</div>;
    }
    export function RecreateJsx({ children }) {
      const child = Children.only(children);
      const Type = child.type;
      return <div><Type {...child.props} selected="yes" /></div>;
    }
    export function Placed({ children }) {
      return <section><b>${implementation}</b>{children}</section>;
    }
    export function Unplaced() { return <b>${implementation}</b>; }
    export function Nested() {
      return <section><Placed><i>Inner child</i></Placed></section>;
    }`;
}

export function contentConsumer(name: string, element: string) {
  return `import { defineScreen } from "@mokly/mokly";
    import { ${[...names, "Pane"].join(", ")} } from "./components.js";
    export default defineScreen({ title: "${name}", description: "", relatedDocs: [],
      render: () => ${element} });`;
}
