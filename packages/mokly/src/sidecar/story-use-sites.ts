import type { StorySite } from "./story-body-edits.js";

export interface JsxSource {
  fileName: string;
  lineNumber: number;
  columnNumber: number;
}

/** The authored columns of the JSX tags in each transformed module. */
export class StoryUseSites {
  private readonly columns = new Map<string, Map<string, number>>();

  record(file: string, sites: StorySite[]): void {
    this.columns.set(
      file,
      new Map(
        sites.map(([line, compiled, authored]) => [
          `${line}:${compiled}`,
          authored,
        ]),
      ),
    );
  }

  authored(site: JsxSource | undefined): JsxSource | undefined {
    if (!site) return;
    const columns = this.columns.get(site.fileName);
    if (!columns) return site;
    const columnNumber = columns.get(`${site.lineNumber}:${site.columnNumber}`);
    return columnNumber === undefined ? undefined : { ...site, columnNumber };
  }
}
