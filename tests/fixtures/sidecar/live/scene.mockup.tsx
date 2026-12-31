import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";

import {
  MockLink,
  ReviewIgnore,
  ReviewIgnoreScope,
  defineComponent,
  mockLink,
  reviewMaterialKey,
} from "@mokly/mokly";

import asset from "./monitor.svg";
import styles, { screen } from "./scene.module.css";
import { Target } from "./target.mockup.js";

declare global {
  interface Window {
    liveFixtureGate?: Promise<void>;
  }
}

const direct = mockLink(Target, "Anchor");
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Check the CommonJS asset loader.
const commonJsAsset: string = require("./monitor.svg");

function LinkedButton({ disabled }: { disabled: boolean }) {
  return (
    <button disabled={disabled} type="button">
      Open composite
    </button>
  );
}

const schema = {
  type: "object",
  additionalProperties: false,
  properties: {
    label: { type: "string" },
    initialFailure: { type: "boolean" },
  },
  required: ["label"],
} as const;

export const Scene = defineComponent({
  path: "group/scene",
  title: "Scene",
  description: "A live React view.",
  propSchema: schema,
  props: { label: "Saved props" },
  slots: ["footer"],
  variants: [
    {
      slug: "wide",
      title: "Wide",
      props: {},
      slots: { footer: <em>Saved slot</em> },
    },
  ],
  render({ footer, label, initialFailure }, { colorScheme, viewport }) {
    const [opened, open] = useState(false);
    const [effectRan, runEffect] = useState(false);
    const [failed, fail] = useState(false);
    const [controlsDisabled, setControlsDisabled] = useState(false);
    const article = useRef<HTMLElement>(null);
    const [layoutReady, setLayoutReady] = useState(false);
    useLayoutEffect(() => {
      const main = document.querySelector("body > main");
      setLayoutReady(
        main !== null && main === article.current?.closest("main"),
      );
    }, []);
    useEffect(() => runEffect(true), []);
    if (typeof window !== "undefined" && window.liveFixtureGate) {
      window.dispatchEvent(new Event("live-fixture-suspended"));
      use(window.liveFixtureGate);
    }
    if (initialFailure || failed) throw new Error("The view failed");
    return (
      <ReviewIgnoreScope enabled>
        <ReviewIgnore id="demo">
          <article className={`${styles.screen} ${screen}`} ref={article}>
            <h1>
              {label}: {viewport}/{colorScheme}
            </h1>
            <img alt="Monitor" src={`${asset}?scale=2#icon`} />
            <img alt="CommonJS monitor" src={`${commonJsAsset}?scale=2#icon`} />
            <p>{process.env.NODE_ENV ?? "Unset mode"}</p>
            <p>{reviewMaterialKey({ label })}</p>
            <p>{renderToStaticMarkup(<b>React server peer</b>)}</p>
            <p>{effectRan ? "Effect ran" : "Effect did not run"}</p>
            <p>
              {layoutReady
                ? "Layout saw the live body"
                : "Layout did not see the live body"}
            </p>
            <button onClick={() => open(true)}>Open links</button>
            <button onClick={() => fail(true)}>Fail the view</button>
            {opened && (
              <>
                {createPortal(
                  <nav aria-label="Live menu">
                    <MockLink to="./target" fragment="Anchor" target="_blank">
                      Open target
                    </MockLink>
                  </nav>,
                  document.body,
                )}
                <a href={direct}>Open definition</a>
                <MockLink asChild to={Target}>
                  <button type="button">Open control</button>
                </MockLink>
                <MockLink asChild to={Target}>
                  <LinkedButton disabled={controlsDisabled} />
                </MockLink>
                <button
                  onClick={() => setControlsDisabled((active) => !active)}
                >
                  Toggle controls
                </button>
                <MockLink to={Target} fragment="é">
                  Open portable link
                </MockLink>
                <MockLink to={Target} target="not a target">
                  Open unmarked link
                </MockLink>
              </>
            )}
            {footer}
          </article>
        </ReviewIgnore>
      </ReviewIgnoreScope>
    );
  },
});
