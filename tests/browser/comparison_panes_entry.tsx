import { Fragment, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  FrameComparison,
  type FrameCompareMode,
} from "@mokly/ui/canvas-comparison";
import { CanvasFrame } from "@mokly/ui/canvas-frame";
import {
  ComparisonLayer,
  ComparisonPane,
  ComparisonSurface,
  ComparisonViewport,
} from "@mokly/ui/comparison-pane";
import { ComparisonPanes } from "@mokly/ui/comparison-stage";
import type { FrameScheme } from "@mokly/ui/preview-frame";
import { SwipeDivider } from "@mokly/ui/swipe-divider";

const sides = ["before", "after"] as const;
type Side = (typeof sides)[number];

function Subject({ component, side }: { component: boolean; side: Side }) {
  return (
    <article
      className="comparison-subject"
      style={{ color: "#2f5945", padding: 24 }}
    >
      {component ? (
        <button
          type="button"
          data-subject={side === "before" ? "previous" : "current"}
        >
          {side === "before" ? "Continue" : "View details"}
        </button>
      ) : (
        <h2>{side === "before" ? "Previous screen" : "Current screen"}</h2>
      )}
    </article>
  );
}

function Layers({ component }: { component: boolean }) {
  return (
    <ComparisonViewport>
      {sides.map((side) => (
        <ComparisonLayer key={side} side={side}>
          <ComparisonSurface>
            <Subject component={component} side={side} />
          </ComparisonSurface>
        </ComparisonLayer>
      ))}
    </ComparisonViewport>
  );
}

function SampleFrame({
  children,
  mode,
  name,
  scheme,
}: {
  children: ReactNode;
  mode: FrameCompareMode;
  name: string;
  scheme: FrameScheme;
}) {
  const large = name === "Screen";
  return (
    <CanvasFrame
      height={large ? 280 : 180}
      kind={name === "Action" ? "component" : "desktop"}
      label={name}
      overlay={
        mode === "swipe" ? (
          <SwipeDivider
            label="Divider"
            position={50}
            onPosition={() => undefined}
          />
        ) : undefined
      }
      scheme={scheme}
      width={large ? 480 : 320}
    >
      <FrameComparison mode={mode}>{children}</FrameComparison>
    </CanvasFrame>
  );
}

document.body.innerHTML = renderToStaticMarkup(
  <>
    <style>{".comparison-frame .comparison-subject > h2 { margin: 0; }"}</style>
    {(["light", "dark"] as const).flatMap((scheme) =>
      (["overlay", "difference"] as const).flatMap((mode) =>
        (["Screen", "Moved screen", "Action"] as const).map((name) => (
          <section
            key={`${scheme}-${mode}-${name}`}
            className="comparison-frame"
            role="group"
            aria-label={`${scheme} ${mode} ${name}`}
          >
            <SampleFrame mode={mode} name={name} scheme={scheme}>
              <Layers component={name === "Action"} />
            </SampleFrame>
          </section>
        )),
      ),
    )}
    {(["light", "dark"] as const).map((scheme) => (
      <Fragment key={scheme}>
        <section
          className="comparison-frame"
          role="group"
          aria-label={`${scheme} side by side`}
        >
          <ComparisonPanes mode="side">
            {sides.map((side) => (
              <ComparisonPane key={side} side={side}>
                <SampleFrame mode="side" name={side} scheme={scheme}>
                  <ComparisonViewport>
                    <ComparisonLayer side={side}>
                      <ComparisonSurface>
                        <Subject component={false} side={side} />
                      </ComparisonSurface>
                    </ComparisonLayer>
                  </ComparisonViewport>
                </SampleFrame>
              </ComparisonPane>
            ))}
          </ComparisonPanes>
        </section>
        <section
          className="comparison-frame"
          role="group"
          aria-label={`${scheme} swipe`}
        >
          <SampleFrame mode="swipe" name="Swipe" scheme={scheme}>
            <Layers component={false} />
          </SampleFrame>
        </section>
      </Fragment>
    ))}
  </>,
);
document.body.dataset["rendered"] = "";
