//! The script that finds a described element in a loaded document and
//! describes it, by the matching rules of the viewer's element references.

/// The styles that a description of an element gives, by their names.
pub(super) const STYLES: [&str; 20] = [
    "display",
    "position",
    "width",
    "height",
    "margin",
    "padding",
    "border",
    "border-radius",
    "color",
    "background-color",
    "font-family",
    "font-size",
    "font-weight",
    "line-height",
    "gap",
    "flex-direction",
    "align-items",
    "justify-content",
    "opacity",
    "box-shadow",
];

/// A function of one argument, `{ ref, regions, root, styles }`. `regions`
/// gives each region of the view's usage by its index: its `kind` and its
/// `key`. `root` tells whether the page is a component's own page, whose
/// region 0 is the body's content without markers. The function lists the
/// layers of the light tree under `body`, as the frame probe lists them, with
/// the region of the innermost marker pair that holds each one. It then
/// follows the path of the description from its owner's top elements, and
/// else scores each candidate of the owner with the description's tag. It
/// walks the nodes itself, because the filter of a tree walker cannot run
/// while the scripts of the page are off. It gives `null` when no element
/// matches. Its `text` and `html` give their first 500 and 2,000 characters
/// with the count of all their characters.
pub(super) const DESCRIBE_ELEMENT: &str = r#"(input) => {
  const { ref, regions, root, styles } = input;
  const MARKER = /^mokly-(instance|slot):(start|end) id="r-(0|[1-9]\d*)"/;
  const HTML = "http://www.w3.org/1999/xhtml";
  const NONE = 2166136261;
  const encoder = new TextEncoder();
  const digest = (text) => {
    let hash = NONE;
    const own = text.replace(/[\t\n\f\r ]+/g, " ").replace(/^ | $/g, "");
    for (const byte of encoder.encode(own)) hash = Math.imul(hash ^ byte, 16777619) >>> 0;
    return hash;
  };
  const cut = (value) => value === null || value.length <= 1024 ? value : [...value].slice(0, 1024).join("");
  const body = document.body;
  if (!body) return null;
  const layers = [];
  const open = root ? [0] : [];
  const visit = (parent, holder) => {
    for (const node of parent.childNodes) {
      if (node.nodeType === 8) {
        const match = MARKER.exec(node.data);
        if (match && match[2] === "start") open.push(Number(match[3]));
        else if (match) open.pop();
      } else if (node.nodeType === 1) {
        const html = node.namespaceURI === HTML;
        if (html && node.localName === "template") continue;
        const quiet = html && node.localName === "noscript";
        let text = "";
        if (!quiet) for (const child of node.childNodes) if (child.nodeType === 3) text += child.data;
        const index = layers.length;
        layers.push({
          node, parent: holder, region: open.length ? open[open.length - 1] : -1,
          tag: cut(node.localName), id: cut(node.getAttribute("id")),
          className: cut(node.getAttribute("class")), text: quiet ? NONE : digest(text),
        });
        if (!quiet) visit(node, index);
      }
    }
  };
  visit(body, -1);
  const keyOf = (region) => region ? region.key : undefined;
  let owner;
  const wanted = ref.owner;
  if (wanted === null) owner = -1;
  else {
    let copy = 0;
    for (let index = 0; index < regions.length && owner === undefined; index++) {
      const region = regions[index];
      if (!region || region.kind !== wanted.kind) continue;
      if (wanted.kind === "root") owner = index;
      else if (keyOf(region) === wanted.key) {
        if (copy === wanted.copy) owner = index;
        copy++;
      }
    }
  }
  if (owner === undefined) return null;
  const kids = new Map();
  const tops = [];
  const childIndex = [], topIndex = [], depth = [];
  layers.forEach((layer, index) => {
    const siblings = kids.get(layer.parent) ?? [];
    childIndex[index] = siblings.length;
    siblings.push(index);
    kids.set(layer.parent, siblings);
    const parent = layer.parent < 0 ? undefined : layers[layer.parent];
    if (parent && parent.region === layer.region) {
      depth[index] = depth[layer.parent] + 1;
      topIndex[index] = -1;
    } else {
      depth[index] = 1;
      topIndex[index] = layer.region === owner ? tops.push(index) - 1 : -2;
    }
  });
  const same = (layer) => layer.tag === ref.tag && layer.id === ref.id && layer.className === ref.className && layer.text === ref.text;
  const path = ref.path;
  let at = tops[path[0]];
  for (let step = 1; step < path.length && at !== undefined; step++) at = (kids.get(at) ?? [])[path[step]];
  let found, match;
  if (at !== undefined && layers[at].region === owner && same(layers[at])) {
    found = at;
    match = "exact";
  } else {
    const misses = [];
    let best, next = -Infinity;
    layers.forEach((layer, index) => {
      if (layer.region !== owner) return;
      const top = topIndex[index] >= 0;
      const step = top ? topIndex[index] : childIndex[index];
      const differs = depth[index] <= path.length && path[depth[index] - 1] !== step;
      const missed = (top ? 0 : misses[layer.parent] ?? 0) + (differs ? 1 : 0);
      misses[index] = Math.min(missed, 2);
      if (layer.tag !== ref.tag) return;
      const points = (layer.id === ref.id ? 2 : 0) + (layer.className === ref.className ? 2 : 0) + (layer.text === ref.text ? 5 : 0);
      const score = points + Math.max(0, 2 - (Math.abs(depth[index] - path.length) + missed));
      if (!best || score > best.score) {
        next = best ? best.score : -Infinity;
        best = { index, score };
      } else next = Math.max(next, score);
    });
    if (best && best.score >= 6 && best.score - next >= 2) {
      found = best.index;
      match = "guess";
    }
  }
  if (found === undefined) return null;
  const layer = layers[found];
  const element = layer.node;
  const rect = element.getBoundingClientRect();
  const computed = getComputedStyle(element);
  const style = {};
  for (const name of styles) style[name] = computed.getPropertyValue(name);
  const part = (value, limit) => {
    const chars = Array.from(value);
    return { value: chars.slice(0, limit).join(""), length: chars.length };
  };
  return {
    match, tag: layer.tag, id: layer.id, className: layer.className,
    text: part((element.textContent ?? "").replace(/\s+/g, " ").trim(), 500),
    html: part(element.outerHTML, 2000),
    box: { x: rect.left + scrollX, y: rect.top + scrollY, width: rect.width, height: rect.height },
    styles: style,
    region: layer.region < 0 ? null : layer.region,
  };
}"#;
