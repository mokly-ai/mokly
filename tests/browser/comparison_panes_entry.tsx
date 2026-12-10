import { Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ComparisonLayer,
  ComparisonPane,
  ComparisonSurface,
  ComparisonViewport,
} from "@mokly/ui/comparison-pane";
import { ComparisonPanes } from "@mokly/ui/comparison-stage";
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

document.body.innerHTML = renderToStaticMarkup(
  <>
    <style>{`
      .comparison-frame .mb-viewport { width: 320px; height: 180px; }
      .comparison-frame[data-fixture-size="large"] .mb-viewport { width: 480px; height: 280px; }
      .comparison-frame .comparison-subject > h2 { margin: 0; }
    `}</style>
    {(["light", "dark"] as const).flatMap((scheme) =>
      (["overlay", "difference"] as const).flatMap((mode) =>
        (["Screen", "Moved screen", "Action"] as const).map((name) => (
          <section
            key={`${scheme}-${mode}-${name}`}
            className="comparison-frame"
            role="group"
            aria-label={`${scheme} ${mode} ${name}`}
            data-preview-color-scheme={scheme}
            data-fixture-size={name === "Screen" ? "large" : "small"}
          >
            <ComparisonPanes mode={mode}>
              <Layers component={name === "Action"} />
            </ComparisonPanes>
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
          data-preview-color-scheme={scheme}
        >
          <ComparisonPanes mode="side">
            {sides.map((side) => (
              <ComparisonPane key={side} side={side}>
                <ComparisonViewport>
                  <ComparisonSurface>
                    <Subject component={false} side={side} />
                  </ComparisonSurface>
                </ComparisonViewport>
              </ComparisonPane>
            ))}
          </ComparisonPanes>
        </section>
        <section
          className="comparison-frame"
          role="group"
          aria-label={`${scheme} swipe`}
          data-preview-color-scheme={scheme}
          style={{ position: "relative", width: 320 }}
        >
          <Layers component={false} />
          <SwipeDivider
            label="Divider"
            position={50}
            onPosition={() => undefined}
          />
        </section>
      </Fragment>
    ))}
  </>,
);
document.body.dataset["rendered"] = "";
