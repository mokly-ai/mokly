import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CanvasIcon } from "@mokly/ui/icons";

import {
  attribute,
  documentElements,
  textContent,
  type HtmlElement,
} from "./html.js";

type Selector = string | readonly string[];
type Outcome = readonly [sentence: string, selectors: readonly Selector[]];
type Disclosure = {
  open: boolean;
  count: number;
  outcomes: readonly Outcome[];
};

const CHEVRON = renderToStaticMarkup(
  createElement(CanvasIcon, { name: "chevron", size: 14 }),
);
const DOCUMENT = renderToStaticMarkup(
  createElement(CanvasIcon, { name: "document", size: 14 }),
);

function escapeText(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function part(text: string): string {
  return `<span class="mbk-evidence-part mbk-reset">${escapeText(text)}</span>`;
}

function title(path: string): string {
  const folders = path.split("/");
  const name = folders.pop()!;
  const folder = folders.map((name) => part(`${name}/`)).join("");
  const folderSpan = folder
    ? ` <span class="mbk-evidence-file-folder mbk-reset">${folder}</span>`
    : "";
  return `<span class="mbk-evidence-file-title mbk-reset"><span class="mbk-evidence-file-name mbk-reset">${escapeText(name)}</span>${folderSpan}</span>`;
}

function countMarkup(count: number): string {
  if (!count) return "";
  const words = count === 1 ? "changed style" : "changed styles";
  return ` <span class="mbk-evidence-count mbk-reset"><span aria-hidden="true" class="mbk-reset">${count}</span><span class="mbk-evidence-count-text mbk-reset">${count} ${words}</span></span>`;
}

function selectorItem(selector: Selector): string {
  const parts = typeof selector === "string" ? [selector] : selector;
  const text = parts.map((text) => (text.trim() ? part(text) : text)).join("");
  return `<li class="mbk-reset"><code class="mbk-reset">${text}</code></li>`;
}

function outcomeMarkup([sentence, selectors]: Outcome): string {
  const list = selectors.length
    ? `<ul class="mbk-evidence-list mbk-evidence-selectors mbk-reset" role="list">${selectors.map(selectorItem).join("")}</ul>`
    : "";
  return `<p class="mbk-reset">${escapeText(sentence)}</p>${list}`;
}

export function evidenceCard(path: string, disclosure?: Disclosure): string {
  const fileTitle = title(path);
  if (!disclosure)
    return `<li class="mbk-reset"><div class="mbk-evidence-file mbk-reset"><div class="mbk-evidence-file-head mbk-reset">${DOCUMENT} ${fileTitle}</div></div></li>`;

  const open = disclosure.open ? ' open=""' : "";
  return (
    `<li class="mbk-reset"><details class="mbk-evidence-file mbk-reset"${open}>` +
    `<summary class="mbk-evidence-file-head mbk-reset">${CHEVRON} ${fileTitle}${countMarkup(disclosure.count)}</summary>` +
    `<div class="mbk-evidence-file-body mbk-reset">${disclosure.outcomes.map(outcomeMarkup).join("")}</div></details></li>`
  );
}

export function changedFileList(...cards: string[]): string {
  return `<ul class="mbk-evidence-list mbk-evidence-files mbk-reset" role="list">${cards.join("")}</ul>`;
}

export function examinedFiles(...paths: string[]): string {
  return (
    '<p class="mbk-reset">Examined and excluded:</p>' +
    `<ul class="mbk-evidence-list mbk-evidence-excluded mbk-reset" role="list">${paths.map((path) => evidenceCard(path)).join("")}</ul>`
  );
}

function hasClass(element: HtmlElement, name: string): boolean {
  return (attribute(element, "class") ?? "").split(/\s+/u).includes(name);
}

export function evidenceFilePaths(markup: string): string[] {
  return documentElements(markup, (node) =>
    hasClass(node, "mbk-evidence-file-title"),
  ).map((title) => {
    const spanText = (name: string) => {
      const span = title.childNodes.find(
        (child) => "tagName" in child && hasClass(child, name),
      );
      return span ? textContent(span) : "";
    };
    return (
      spanText("mbk-evidence-file-folder") + spanText("mbk-evidence-file-name")
    );
  });
}

export function evidenceSelectorTexts(markup: string): string[] {
  return documentElements(markup, (node) => {
    const item = node.parentNode;
    if (node.tagName !== "code" || !item || !("tagName" in item)) return false;
    const list = item.parentNode;
    return (
      list !== null &&
      "tagName" in list &&
      hasClass(list, "mbk-evidence-selectors")
    );
  }).map(textContent);
}
