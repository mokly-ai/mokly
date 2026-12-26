import type { StorySite } from "./story-body-edits.js";
import type { JsxSource } from "./wrapper-keys.js";

interface FileSites {
  fileName: string;
  places: Map<string, Pick<JsxSource, "lineNumber" | "columnNumber">>;
}

/** The authored positions of the call sites in the modules whose JSX moved before its compiler read it. */
export class JsxSites {
  private readonly files = new Map<string, FileSites>();

  /**
   * Register the call sites that name the file `name`, and their authored
   * file. A module can register twice: first the sites that a later plugin
   * moved, then those of the source transform, which are out of date.
   */
  add(name: string, sites: readonly StorySite[], fileName = name): void {
    if (this.files.has(name)) return;
    const places: FileSites["places"] = new Map();
    for (const [line, compiled, columnNumber, lineNumber = line] of sites)
      places.set(`${line}:${compiled}`, { lineNumber, columnNumber });
    this.files.set(name, { fileName, places });
  }

  /** The authored form of a compiled call site. An unknown site of a registered file has none. */
  source(site: JsxSource | undefined): JsxSource | undefined {
    const file = site && this.files.get(site.fileName);
    if (!file) return site;
    const place = file.places.get(`${site.lineNumber}:${site.columnNumber}`);
    return place && { fileName: file.fileName, ...place };
  }
}
