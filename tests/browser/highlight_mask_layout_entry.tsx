import { renderToStaticMarkup } from "react-dom/server";

import { HighlightLabel, LabelLayer } from "@mokly/ui/highlight-label";
import { HighlightMask } from "@mokly/ui/highlight-mask";

const boxes = [
  { x: 20, y: 48, width: 120, height: 38, text: "Action · primary" },
  { x: 20, y: 128, width: 170, height: 38, text: "Action · secondary" },
];

document.body.innerHTML = renderToStaticMarkup(
  <>
    <style>{`
      .mask-demo { width: 250px; height: 220px; position: relative; transform-origin: top left; }
      .mask-subject { position: absolute; }
      .mask-demo > svg { position: absolute; top: 0; left: 0; }
    `}</style>
    {[0.38, 0.42, 0.72, 1].map((scale) => (
      <section
        key={scale}
        className="mask-demo"
        aria-label={`Frame at ${scale}`}
        style={{ transform: `scale(${scale})` }}
      >
        {boxes.map(({ x, y, width, height, text }) => (
          <button
            className="mask-subject"
            key={text}
            type="button"
            style={{ left: x, top: y, width, height }}
          >
            {text}
          </button>
        ))}
        <HighlightMask boxes={boxes} width={250} height={220} />
        <LabelLayer>
          {scale >= 0.6 &&
            boxes.map(({ x, y, text }) => (
              <HighlightLabel
                key={text}
                left={x}
                top={y - 26}
                text={text}
                interactive={false}
              />
            ))}
        </LabelLayer>
      </section>
    ))}
  </>,
);
document.body.dataset["rendered"] = "";
