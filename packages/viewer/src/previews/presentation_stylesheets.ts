import { propertyOf } from "@mokly/frame/internal";

/** Select persistent sheets and sheets in the document's preferred style set. */
export function activeStylesheets(doc: Document): Element[] {
  const select = propertyOf(doc, "querySelectorAll");
  const sheets = Array.from(select.call(doc, "style, link[href]")).filter(
    (element) => {
      const type = element.getAttribute("type")?.trim().toLowerCase();
      if (type && type !== "text/css") return false;
      return (
        element.localName === "style" ||
        (rel(element).includes("stylesheet") &&
          !element.hasAttribute("disabled"))
      );
    },
  );
  const defaultStyle = Array.from(select.call(doc, "meta[http-equiv][content]"))
    .find(
      (meta) =>
        meta.getAttribute("http-equiv")?.toLowerCase() === "default-style",
    )
    ?.getAttribute("content");
  const preferred =
    defaultStyle ||
    sheets
      .find((sheet) => title(sheet) && !alternate(sheet))
      ?.getAttribute("title");
  return sheets.filter((sheet) => {
    const name = title(sheet);
    return name === "" ? !alternate(sheet) : name === preferred;
  });
}

function title(sheet: Element): string {
  return sheet.getAttribute("title") ?? "";
}

function alternate(sheet: Element): boolean {
  return sheet.localName === "link" && rel(sheet).includes("alternate");
}

function rel(link: Element): string[] {
  return (link.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
}
