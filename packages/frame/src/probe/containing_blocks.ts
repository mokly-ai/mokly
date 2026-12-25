/** The CSS containing-block chain that clipping and scrolling follow. */

/** The position of a box decides which ancestors hold it: 0 in flow, 1 absolute, 2 fixed. */
export type Escape = 0 | 1 | 2;

const set = (value: string | undefined): boolean => !!value && value !== "none";

/** An inline box of HTML takes no transform, containment, or overflow. */
export const inlineBox = (
  element: Element,
  style: CSSStyleDeclaration,
): boolean => style.display === "inline" && "offsetWidth" in element;

/** Containment does not apply to an inline box or to the rows of a table. */
const containable = (element: Element, style: CSSStyleDeclaration): boolean =>
  !inlineBox(element, style) &&
  !/^table-(row|header|footer|column)/.test(style.display);

export const paintContained = (
  element: Element,
  style: CSSStyleDeclaration,
): boolean =>
  containable(element, style) &&
  (/(paint|strict|content)/.test(style.contain) ||
    /(auto|hidden)/.test(style.contentVisibility));

export const skipsContent = (
  element: Element,
  style: CSSStyleDeclaration,
): boolean =>
  containable(element, style) && style.contentVisibility === "hidden";

export const escapeOf = (style: CSSStyleDeclaration): Escape =>
  style.position === "fixed" ? 2 : style.position === "absolute" ? 1 : 0;

/**
 * Whether the browser paints an element in its top layer, so that no ancestor
 * clips it and only the viewport scrolls it.
 */
export const inTopLayer = (
  element: Element,
  style: CSSStyleDeclaration,
): boolean => {
  if (!escapeOf(style)) return false;
  const overlay = style.getPropertyValue("overlay");
  if (overlay) return overlay === "auto";
  // The control of a form can hide a method of the form behind its name.
  const { prototype } = (
    element.ownerDocument.defaultView as Window & typeof globalThis
  ).Element;
  return prototype.matches.call(
    element,
    ":is(:modal,:popover-open,:fullscreen)",
  );
};

/** Whether an element has any containment, also through another property. */
export const contained = (style: CSSStyleDeclaration): boolean =>
  set(style.contain) ||
  /(auto|hidden)/.test(style.contentVisibility) ||
  /size/.test(style.containerType);

const effects = ["filter", "backdropFilter"] as const;
const transforms = [
  "transform",
  "translate",
  "rotate",
  "scale",
  "perspective",
  "offsetPath",
] as const;

/** Whether an ancestor holds a box with this escape, so that its overflow applies. */
export function holds(
  element: Element,
  style: CSSStyleDeclaration,
  escape: Escape,
): boolean {
  if (style.display === "contents") return false;
  if (
    !escape ||
    element.localName === "foreignObject" ||
    (escape === 1 &&
      (style.position !== "static" ||
        element === element.ownerDocument.scrollingElement))
  )
    return true;
  const hinted = (pattern: string) =>
    new RegExp(`(^|[ ,])(${pattern})(,|$)`).test(style.willChange);
  return (
    effects.some((property) => set(style[property])) ||
    hinted("filter|backdrop-filter") ||
    (escape === 1 && hinted("position")) ||
    paintContained(element, style) ||
    (containable(element, style) && /layout/.test(style.contain)) ||
    (!inlineBox(element, style) &&
      (transforms.some((property) => set(style[property])) ||
        style.transformStyle === "preserve-3d" ||
        hinted(
          "transform|translate|rotate|scale|perspective|offset-path|transform-style|contain",
        )))
  );
}
