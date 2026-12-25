export const suspenseCases = [
  "pendingUse",
  "abandonedUse",
  "abandonedWrapper",
  "abandonedLink",
  "errorInsideSuspense",
  "slotInInnerSuspense",
  "numbering",
] as const;

export const suspenseNames = ["Pending", "Healthy", "Boom", "Card", "Lazy"];

export const suspenseComponents = `
import { Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent, MockLink, ReviewIgnore } from "@mokly/mokly";

const pending = new Promise(() => {});
export function Pending() { throw pending; }
export function Healthy({ label = "Working" }) { return <b>{label}</b>; }
export function Boom() { throw new Error("Product error"); }
export function Card({ children }) { return <section>{children}</section>; }
export function Lazy({ children }) {
  return <Suspense fallback={<i>Inner fallback</i>}>{children}</Suspense>;
}
function Untagged() { throw pending; }
function BadgeOutput({ label, children }) { return <b>{label}{children}</b>; }

export const Badge = defineComponent({
  path: "badge", title: "Badge", description: "",
  propSchema: { type: "object", additionalProperties: false,
    properties: { label: { type: "string" } }, required: ["label"] },
  props: { label: "Saved" }, slots: ["children"],
  render: BadgeOutput,
});

/** Puts the encoded markup of a nested render into the output. */
function NestedMarkup({ wrap, encode }) {
  const markup = renderToStaticMarkup(<Badge.Component label="Icon" />);
  const encoded = Array.from(markup, (character) => encode(character.codePointAt(0))).join("");
  return <div dangerouslySetInnerHTML={{ __html: wrap(encoded) }} />;
}

const fallback = <i>Fallback</i>;
export const cases = {
  pendingUse: () => <Suspense fallback={fallback}><Pending><b>Content</b></Pending></Suspense>,
  abandonedUse: () => (
    <Suspense fallback={fallback}>
      <Card><Healthy /></Card>
      <Untagged />
    </Suspense>
  ),
  abandonedWrapper: (plain) => {
    const Component = plain ? BadgeOutput : Badge.Component;
    return <Suspense fallback={fallback}>
      <Component label="Saved"><em>Slot</em></Component>
      <Untagged />
    </Suspense>;
  },
  abandonedLink: (plain) => (
    <Suspense fallback={fallback}>
      {plain ? <a href="mock:screen">Link</a> : <MockLink to="screen" asChild><a>Link</a></MockLink>}
      <Untagged />
    </Suspense>
  ),
  errorInsideSuspense: () => (
    <Suspense fallback={fallback}>
      <Healthy />
      <Boom />
    </Suspense>
  ),
  slotInInnerSuspense: () => (
    <Card><Lazy><Healthy key="healthy" label="In slot" /><Untagged key="pending" /></Lazy></Card>
  ),
  numbering: () => (
    <>
      <Healthy label="Before" />
      <Suspense fallback={fallback}><Healthy label="Abandoned" /><Untagged /></Suspense>
      <Healthy label="After" />
    </>
  ),
  abandonedIgnore: () => (
    <>
      <Suspense fallback={fallback}>
        <ReviewIgnore id="same">Discarded</ReviewIgnore>
        <Untagged />
      </Suspense>
      <ReviewIgnore id="same">Kept</ReviewIgnore>
    </>
  ),
  partialPair: () => {
    const markup = renderToStaticMarkup(<Badge.Component label="Partial" />);
    const missingEnd = markup.replace(/<template[^>]*><\\/template>$/u, "");
    return <div dangerouslySetInnerHTML={{ __html: missingEnd }} />;
  },
  nestedWrapper: () => {
    const markup = renderToStaticMarkup(<Badge.Component label="Icon" />);
    return <div data-url={"data:image/svg+xml," + encodeURIComponent(markup)} />;
  },
  encodedText: () => <NestedMarkup wrap={(token) => "<p>" + token + "</p>"}
    encode={(code) => "&#" + code + ";"} />,
  encodedAttribute: () => <NestedMarkup wrap={(token) => '<p title="' + token + '"></p>'}
    encode={(code) => "&#x" + code.toString(16) + ";"} />,
  encodedTextarea: () => <NestedMarkup wrap={(token) => "<textarea>" + token + "</textarea>"}
    encode={(code) => "&#X00" + code.toString(16).toUpperCase()} />,
  encodedDuplicate: () => <NestedMarkup wrap={(token) => '<p title="" title="' + token + '"></p>'}
    encode={(code) => "&#0" + code} />,
  outOfRangeReferences: () => <p dangerouslySetInnerHTML={{ __html: "&#x110000;&#99999999999;" }} />,
};`;

export const suspenseScreen = `
import { defineScreen } from "@mokly/mokly";
import { cases } from "./suspense.js";
export { Badge } from "./suspense.js";
export default defineScreen({
  path: "screen", title: "Suspense", description: "",
  props: { scenario: "pendingUse" },
  propSchema: { type: "object", additionalProperties: false,
    properties: { scenario: { type: "string" } }, required: ["scenario"] },
  variants: ${JSON.stringify(
    suspenseCases.slice(1).map((scenario) => ({
      slug: scenario.toLowerCase(),
      title: scenario,
      props: { scenario },
    })),
  )},
  render({ scenario, plain }) { return cases[scenario](plain); },
});`;

export const suspenseRenderer = `
import { Suspense } from "react";
import { Pending } from "./suspense.js";
export default function render({ entry, node }) {
  return entry.path === "badge"
    ? <Suspense fallback={<p>Renderer fallback</p>}>{node}<Pending /></Suspense>
    : node;
}`;
