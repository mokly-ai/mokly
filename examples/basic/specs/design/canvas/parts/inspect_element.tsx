import { Fragment } from "react";

import { mockLink } from "@mokly/mokly";

import { CanvasGlyph } from "../../library/canvas/glyphs.js";
import { useDesignInstance } from "../../library/composition.js";
import { boxModel } from "../../library/inspector/box-model.js";
import { MetaRow } from "../../parts/metadata_row.js";

import {
  elementName,
  type CanvasElement,
  type ElementOwner,
  type ElementSource,
} from "./elements.js";
import { WrappingPath } from "./inspect.js";
import { StepButton, StepsRow, sectionClass } from "./inspect_selection.js";
import { contentSize, instanceLabel, instanceSize } from "./instances.js";

/**
 * The chip that names the element's owner and selects it: the owning
 * instance, as a link to the artboard that shows it selected, or the screen,
 * which a reader selects by clearing the selection, as a picture of itself.
 */
function OwnerChip({ owner }: { owner: ElementOwner }) {
  if (owner.kind === "screen")
    return (
      <span className="cv-ins-chip" data-cv-kind="screen">
        <CanvasGlyph name="screen" size={12} />
        {owner.title}
      </span>
    );
  return (
    <a className="cv-ins-chip" href={mockLink(owner.instance.page)}>
      <CanvasGlyph name="component" size={12} />
      {instanceLabel(owner.instance)}
    </a>
  );
}

/** The quiet chevron between two steps of the path, which no reader hears. */
function PathSeparator() {
  return (
    <span aria-hidden="true" className="cv-el-sep">
      ›
    </span>
  );
}

/**
 * The element's path from the owner's top element: each ancestor a button
 * that selects it, and the selected element last, as the current step.
 */
function ElementPath({ element }: { element: CanvasElement }) {
  return (
    <ol aria-label="Element path" className="cv-el-path">
      {element.path.map((step, index) => (
        <Fragment key={index}>
          <li>
            {index === 0 ? null : <PathSeparator />}
            <StepButton step={step} />
          </li>{" "}
        </Fragment>
      ))}
      <li>
        {element.path.length === 0 ? null : <PathSeparator />}
        <span aria-current="true" className="cv-el-step" data-cv-current="">
          {elementName(element)}
        </span>
      </li>
    </ol>
  );
}

/**
 * Where the source has the element: its own line in an HTML template; the
 * line where its owning instance is used, after the component's name, for an
 * element that a React render made; or the screen's source file.
 */
function SourceLine({
  owner,
  source,
}: {
  owner: ElementOwner;
  source: ElementSource;
}) {
  const path =
    source.kind === "screen" ? source.path : `${source.path}:${source.line}`;
  return (
    <p className="cv-source">
      <CanvasGlyph
        name={source.kind === "invocation" ? "component" : "document"}
        size={13}
      />
      <span>
        {source.kind === "invocation" && owner.kind === "instance" ? (
          <span className="cv-source-owner">
            {owner.instance.component} at{" "}
          </span>
        ) : null}
        <WrappingPath path={path} />
      </span>
    </p>
  );
}

/**
 * The Selection section with an element selected: the chip of its owner and
 * the frame it was picked on, its path from the owner's top element, its
 * tag, `id` and classes, its size and box model, its children, and where the
 * source has it. The path's steps, the owner's chip and the children are
 * buttons, so a keyboard reader moves up and down from the selection.
 */
export function InspectElementSelected({
  element,
  initial,
}: {
  element: CanvasElement;
  /** The panel opens scrolled to the Selection section. */
  initial?: boolean | undefined;
}) {
  const size = instanceSize(element);
  return (
    <section aria-label="Selection" className={sectionClass(initial)}>
      <h3 className="cv-sec-head">
        <OwnerChip owner={element.owner} />{" "}
        <span className="cv-sec-count">{element.frame.label}</span>
      </h3>
      <ElementPath element={element} />
      <dl className="cv-props">
        <MetaRow label="Tag" name="element-tag" presentation="props">
          <code className="cv-value">{element.tag}</code>
        </MetaRow>
        {element.idAttribute === undefined ? null : (
          <MetaRow label="id" name="element-id" presentation="props">
            <code className="cv-value">{element.idAttribute}</code>
          </MetaRow>
        )}
        {element.classes.length === 0 ? null : (
          <MetaRow label="Classes" name="element-classes" presentation="props">
            <code className="cv-value">{element.classes.join(" ")}</code>
          </MetaRow>
        )}
        <MetaRow label="Size" name="size" presentation="props">
          <code className="cv-value">
            {size.width} × {size.height}
          </code>
        </MetaRow>
      </dl>
      <boxModel.Component
        moklyInstance={useDesignInstance("box-model")}
        top={element.padding.top}
        right={element.padding.right}
        bottom={element.padding.bottom}
        left={element.padding.left}
        {...contentSize(element)}
      />
      {element.children.length === 0 ? null : (
        <StepsRow
          label="Children"
          name="element-children"
          steps={element.children}
        />
      )}
      <SourceLine owner={element.owner} source={element.source} />
    </section>
  );
}
