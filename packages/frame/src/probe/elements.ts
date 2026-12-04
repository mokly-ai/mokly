import type { ElementBoundary, ElementCheck } from "../frame_adapter.js";

import { boxListBudget, checkBoxEntry } from "./box_budget.js";
import { measureBoxModel, scrollFirstBox } from "./element_geometry.js";
import { elementGeometry } from "./geometry.js";
import { MAX_ELEMENT_COUNT } from "./values.js";

const HTML = "http://www.w3.org/1999/xhtml";

function indexElements(doc: Document) {
  const elements: Element[] = [];
  const numbers = new WeakMap<Element, number>();
  const siblings: Element[] = [];
  const body = doc.body;
  let node =
    body?.localName === "body" && body.namespaceURI === HTML
      ? body.firstElementChild
      : null;
  while (node) {
    const html = node.namespaceURI === HTML;
    const template = html && node.localName === "template";
    if (!template) {
      numbers.set(node, elements.length);
      elements.push(node);
    }
    const child =
      !template && !(html && node.localName === "noscript")
        ? node.firstElementChild
        : null;
    const sibling = node.nextElementSibling;
    if (child && sibling) siblings.push(sibling);
    node = child ?? sibling ?? siblings.pop() ?? null;
  }
  return { elements, numbers };
}

function checksum(elements: readonly Element[]): number {
  const encoder = new TextEncoder();
  const digests = new Map<string, number>();
  let hash = 2166136261;
  for (const { localName } of elements) {
    let digest = digests.get(localName);
    if (digest === undefined) {
      digest = 2166136261;
      for (const byte of encoder.encode(localName))
        digest = Math.imul(digest ^ byte, 16777619);
      digests.set(localName, digest);
    }
    for (let shift = 0; shift < 32; shift += 8)
      hash = Math.imul(hash ^ ((digest >>> shift) & 0xff), 16777619);
  }
  return hash >>> 0;
}

export function elementInspection(doc: Document) {
  let index: ReturnType<typeof indexElements> | undefined;
  let tagChecksum: number | undefined;
  let accepted: ElementCheck | undefined;
  const read = () => (index ??= indexElements(doc));
  const verify = (check: ElementCheck | undefined) => {
    if (!check) throw "invalid-boundary";
    const { elements } = read();
    if (
      elements.length > MAX_ELEMENT_COUNT ||
      elements.length !== check.count ||
      (tagChecksum ??= checksum(elements)) !== check.tagChecksum
    )
      throw "invalid-boundary";
    return elements;
  };
  const checked = () => verify(accepted);
  const at = (elements: readonly Element[], number: number): Element => {
    const element = elements[number];
    if (!element) throw "missing-instance";
    return element;
  };
  return {
    invalidate() {
      index = undefined;
      tagChecksum = undefined;
    },
    numberAt(target: Element | null): number | undefined {
      if (!target || target === doc.body || target === doc.documentElement)
        return undefined;
      const { numbers } = read();
      for (let node: Element | null = target; node; node = node.parentElement) {
        const number = numbers.get(node);
        if (number !== undefined)
          return number < MAX_ELEMENT_COUNT ? number : undefined;
      }
    },
    __eventElement(number: number | undefined): number | undefined {
      try {
        checked();
        return number;
      } catch {
        return undefined;
      }
    },
    check(check: ElementCheck, validate: () => void): void {
      accepted = undefined;
      validate();
      verify(check);
      accepted = { ...check };
    },
    checked,
    list(requested: readonly number[]): readonly ElementBoundary[] {
      const elements = checked();
      if (requested.length > 1024) throw "limit";
      const sorted = [...new Set(requested)].sort((a, b) => a - b);
      if (sorted.length === 0) return [];
      const nodes = sorted.map((number) => at(elements, number));
      const boxesFor = elementGeometry(doc);
      const addBoxes = boxListBudget();
      return nodes.map((node, index) => {
        const boxes = boxesFor(node);
        checkBoxEntry(boxes.length);
        addBoxes(boxes.length);
        return { element: sorted[index]!, boxes };
      });
    },
    boxModel(number: number) {
      return measureBoxModel(at(checked(), number));
    },
    scroll(number: number): void {
      const element = at(checked(), number);
      scrollFirstBox(
        doc,
        () => element.getClientRects()[0],
        element.parentElement,
      );
    },
  };
}
