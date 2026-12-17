import { fileURLToPath } from "node:url";

import { DOCS_OVERVIEW, DOCS_PAGES } from "../src/docs/pages.ts";
import { settings } from "../src/settings.ts";

import { checkAgentDocs } from "./links/agent-docs.ts";
import { checkLinks } from "./links/check.ts";
import { checkSearch } from "./links/search.ts";

try {
  const root =
    process.argv[2] ?? fileURLToPath(new URL("../dist", import.meta.url));
  const count = await checkLinks(root, settings.origin);
  const indexed = await checkSearch(root);
  const twins = await checkAgentDocs(root, settings.origin, [
    DOCS_OVERVIEW.route,
    ...DOCS_PAGES.map((page) => page.route),
  ]);
  process.stdout.write(
    `site:links passed (${count} references inspected, ${indexed} documentation pages indexed, ${twins} Markdown twins listed in llms.txt).\n`,
  );
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
