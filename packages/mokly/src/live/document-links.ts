import { replaceAssetTokens } from "./asset-urls.js";
import { linkControls } from "./link-controls.js";
import type { LinkAddress } from "./link-values.js";

const marker = "data-mokly-link";
const targetMarker = "data-mokly-target";
const inactiveContainer =
  '[inert], [aria-disabled="true"], [aria-busy="true"], fieldset[disabled]';

interface WrittenLink {
  address: LinkAddress;
  href: string | null;
}

/** Resolve initial and later React commits, including links returned by consumer components. */
export function documentLinks(
  container: HTMLElement,
  address: (value: string) => LinkAddress | undefined,
) {
  const known = new WeakMap<Element, WrittenLink>();
  const baseTarget = () =>
    document.querySelector("base[target]")?.getAttribute("target") ?? null;

  function element(node: Element) {
    for (const { name, value } of node.attributes) {
      const rewritten = replaceAssetTokens(value);
      if (value !== rewritten) node.setAttribute(name, rewritten);
    }
    const metadata = node.getAttribute("data-nav-href");
    const destination = metadata === null ? undefined : address(metadata);
    if (destination) node.setAttribute("data-nav-href", destination.href);
    if (!node.matches("a, area")) return;
    const current = node.getAttribute("href");
    const previous = known.get(node);
    const link =
      previous && previous.href === current
        ? previous.address
        : current !== null
          ? address(current)
          : undefined;
    if (!link) {
      if (previous) {
        known.delete(node);
        node.removeAttribute(marker);
        node.removeAttribute(targetMarker);
      }
      return;
    }
    const holder = linkControls.has(node) ? node.firstElementChild : null;
    const control = holder?.firstElementChild;
    if (control) {
      for (const name of [
        "target",
        "download",
        "rel",
        "referrerpolicy",
        "aria-labelledby",
      ])
        attribute(node, name, control.getAttribute(name));
      attribute(
        node,
        "aria-label",
        control.getAttribute("aria-label") ?? control.textContent,
      );
      attribute(node, "data-mokly-link-control", control.localName);
    }
    const target = browsingTarget(node.getAttribute("target") ?? baseTarget());
    const inactive =
      (control || node.hasAttribute("data-mokly-link-control")) &&
      (node.closest(inactiveContainer) ||
        control?.matches(`${inactiveContainer}, [disabled]`));
    const href = inactive ? null : link.href;
    if (holder) attribute(holder, "inert", inactive ? null : "");
    if (inactive) attribute(node, "data-nav-href", link.href);
    else if (previous?.href === null) attribute(node, "data-nav-href", null);
    attribute(node, "href", href);
    attribute(
      node,
      marker,
      inactive || target === undefined ? null : (link.marker ?? null),
    );
    attribute(
      node,
      targetMarker,
      !inactive && link.marker && target ? target : null,
    );
    known.set(node, { address: link, href });
  }

  function visit(node: Node) {
    if (node instanceof Text) {
      const rewritten = replaceAssetTokens(node.data);
      if (rewritten !== node.data) node.data = rewritten;
    } else if (node instanceof Element) {
      element(node);
      for (const child of node.childNodes) visit(child);
    }
  }

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const node = record.target;
      if (record.type === "childList")
        for (const child of record.addedNodes) visit(child);
      else if (node instanceof Text) visit(node);
      else if (node instanceof Element) {
        element(node);
        if (
          ["disabled", "inert", "aria-disabled", "aria-busy"].includes(
            record.attributeName ?? "",
          )
        )
          for (const link of node.querySelectorAll(
            "a[data-mokly-link-control]",
          ))
            element(link);
      }
      const parent = node instanceof Element ? node : node.parentElement;
      for (
        let ancestor = parent;
        ancestor && ancestor !== container;
        ancestor = ancestor.parentElement
      ) {
        if (!linkControls.has(ancestor)) continue;
        element(ancestor);
        break;
      }
    }
  });

  return {
    connect() {
      for (const child of container.childNodes) visit(child);
      observer.observe(container, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
      });
    },
    disconnect: () => observer.disconnect(),
  };
}

function attribute(node: Element, name: string, value: string | null) {
  if (node.getAttribute(name) === value) return;
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
}

/** Empty means self; undefined means the link cannot be forwarded. */
function browsingTarget(value: string | null): string | undefined {
  const lower = value?.toLowerCase() ?? "";
  if (!lower || lower === "_self") return "";
  if (["_blank", "_parent", "_top"].includes(lower)) return lower;
  if (
    value &&
    value.length <= 256 &&
    /^[A-Za-z0-9][A-Za-z0-9._:-]*$/u.test(value)
  )
    return value;
}
