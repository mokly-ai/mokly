/**
 * The map converter: element numbers of an element map and the runtime check
 * of the map against the document. The viewer still names elements by map
 * number, until it reads the element layers.
 */

import {
  extendTagChecksum,
  FNV1A_OFFSET_BASIS,
  MAX_ELEMENT_COUNT,
  tagDigest,
} from "@mokly/model";

import type { ElementCheck } from "../frame_adapter.js";

import { elementRequests } from "./element_requests.js";
import { isHtml, layerRoot } from "./layer_walk.js";

function indexElements(doc: Document) {
  const elements: Element[] = [];
  const numbers = new WeakMap<Element, number>();
  const siblings: Element[] = [];
  let node = layerRoot(doc)?.firstElementChild ?? null;
  while (node) {
    const template = isHtml(node, "template");
    if (!template) {
      numbers.set(node, elements.length);
      elements.push(node);
    }
    const child =
      !template && !isHtml(node, "noscript") ? node.firstElementChild : null;
    const sibling = node.nextElementSibling;
    if (child && sibling) siblings.push(sibling);
    node = child ?? sibling ?? siblings.pop() ?? null;
  }
  return { elements, numbers };
}

function checksum(elements: readonly Element[]): number {
  const digests = new Map<string, number>();
  let hash = FNV1A_OFFSET_BASIS;
  for (const { localName } of elements) {
    let digest = digests.get(localName);
    if (digest === undefined) {
      digest = tagDigest(localName);
      digests.set(localName, digest);
    }
    hash = extendTagChecksum(hash, digest);
  }
  return hash;
}

export function elementNumbers(doc: Document) {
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
  const requests = elementRequests(doc, (number) => {
    const element = checked()[number];
    if (!element) throw "missing-instance";
    return element;
  });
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
    list(requested: readonly number[]) {
      checked();
      return requests.list(requested);
    },
    boxModel: requests.boxModel,
    scroll: requests.scroll,
  };
}
