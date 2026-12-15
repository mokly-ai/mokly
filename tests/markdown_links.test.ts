import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { Marked, type Token, type TokensList } from "marked";

import { repositoryRoot } from "./helpers/fixture.js";
import { followUpPaths } from "./helpers/markdown_fields.js";
import { siteContent, siteRoutes } from "./helpers/site_routes.js";

const listed = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { cwd: repositoryRoot, encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
/** The cloud license paths. Their Markdown includes the site pages. */
const cloud =
  /^(?:apps\/|crates\/mkc-|infra\/|packages\/(?:app|desktop|tokens)\/|scripts\/cloud\/)/;
const markdown = listed.filter(
  (file) =>
    file.endsWith(".md") &&
    (file === "AGENTS.md" ||
      file.startsWith("docs/") ||
      file.startsWith("plans/") ||
      path.basename(file) === "README.md" ||
      cloud.test(file)),
);
const tracked = execFileSync("git", ["ls-files", "--cached", "-z"], {
  cwd: repositoryRoot,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);
/**
 * Every plan and follow-up item is private, so a public copy tracks no file
 * under plans/. A local draft that Git does not track requires no count.
 */
const tracksPlans = tracked.some(
  (file) => file.startsWith("plans/") && file.endsWith(".md"),
);
const tracksFollowUps = tracked.some((file) =>
  file.startsWith("plans/follow-ups/"),
);
const parser = new Marked({ gfm: true });
const contents = new Map<string, string>();
const parsed = new Map<string, Promise<TokensList>>();

async function read(file: string): Promise<string> {
  let content = contents.get(file);
  if (content === undefined) {
    content = await fs.readFile(path.join(repositoryRoot, file), "utf8");
    contents.set(file, content);
  }
  return content;
}

function readTokens(file: string): Promise<TokensList> {
  let tokens = parsed.get(file);
  if (tokens === undefined) {
    tokens = read(file).then((text) => parser.lexer(text));
    parsed.set(file, tokens);
  }
  return tokens;
}

function links(tokens: TokensList): string[] {
  const result = new Set(Object.values(tokens.links).map((link) => link.href));
  parser.walkTokens(tokens, (token: Token) => {
    if (token.type === "link" || token.type === "image") result.add(token.href);
  });
  return [...result];
}

function anchors(text: string): Set<string> {
  const found = new Set<string>();
  const repeated = new Map<string, number>();
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const heading = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1];
    if (!heading) continue;
    const slug = heading
      .toLowerCase()
      .replace(/<[^>]+>/g, "")
      .replace(/[^\p{L}\p{N}_\-\s]/gu, "")
      .trim()
      .replace(/\s/g, "-");
    const count = repeated.get(slug) ?? 0;
    repeated.set(slug, count + 1);
    found.add(count ? `${slug}-${count}` : slug);
  }
  for (const match of text.matchAll(/<a\s+(?:id|name)=["']([^"']+)["']/g))
    found.add(match[1]!);
  return found;
}

test("a Markdown parser decides which text is a link", () => {
  const linksInText = (text: string) => links(parser.lexer(text));
  assert.deepEqual(linksInText("`[a](a.md)` ``[b](`b`)`` [c](c.md)"), ["c.md"]);
  assert.deepEqual(linksInText("an unclosed ` [d](d.md)"), ["d.md"]);
  assert.deepEqual(linksInText("`a span that\nwraps [e](e.md)` [f](f.md)"), [
    "f.md",
  ]);
  assert.deepEqual(linksInText("`a wrapped\nspan` [g](g.md) `h`"), ["g.md"]);
  assert.deepEqual(linksInText("\\` [i](i.md) \\`"), ["i.md"]);
  assert.deepEqual(linksInText("```\n[j](j.md)\n```"), []);
  assert.deepEqual(linksInText('![k](k.png) [l](l.md "Title")'), [
    "k.png",
    "l.md",
  ]);
  assert.deepEqual(linksInText("[m][ref]\n\n[ref]: m.md"), ["m.md"]);
});

test("a Markdown parser decides which follow-up paths a field names", () => {
  const fields = [
    "- **Location:** `plans/follow-ups/location.md`",
    "- **Related:** `plans/follow-ups/label.md`",
    "  continued with `plans/follow-ups/continued.md#heading`",
    "  - `plans/follow-ups/nested.md:19-21`",
    "  - [`plans/follow-ups/inline-label.md`](inline.md)",
    "  - [`plans/follow-ups/reference-label.md`][reference]",
    "  - `plans/follow-ups/*.md`",
    "",
    "  ```md",
    "  `plans/follow-ups/fenced.md`",
    "  ```",
    "",
    "  | Example |",
    "  | --- |",
    "  | `plans/follow-ups/table.md` |",
    "- **Recommendation:** `plans/follow-ups/another-field.md`",
    "- **Previous examples:** `plans/follow-ups/previous.md:33`",
    "",
    "**Related:** See `plans/follow-ups/paragraph.md`.",
    "",
    "**Action:** See `plans/follow-ups/ignored-paragraph.md`.",
    "",
    "[reference]: reference.md",
  ].join("\n");
  assert.deepEqual(followUpPaths(parser.lexer(fields)), [
    "plans/follow-ups/label.md",
    "plans/follow-ups/continued.md",
    "plans/follow-ups/nested.md",
    "plans/follow-ups/table.md",
    "plans/follow-ups/previous.md",
    "plans/follow-ups/paragraph.md",
  ]);
});

test("local links and site routes resolve and anchors match GitHub headings", async () => {
  const failures: string[] = [];
  const routes = siteRoutes(new Set(listed));
  let protocolLinks = 0;
  let planLinks = 0;
  let routeLinks = 0;
  for (const source of markdown) {
    for (const destination of links(await readTokens(source))) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(destination)) continue;
      const [relative, hash] = destination.split("#", 2);
      if (!relative && !hash) continue;
      let target: string;
      if (source.startsWith(siteContent) && relative?.startsWith("/")) {
        routeLinks++;
        const route = routes.get(decodeURIComponent(relative.split("?")[0]!));
        if (!route) {
          failures.push(`${source} -> ${destination}: missing site route`);
          continue;
        }
        target = route;
      } else {
        const candidate = relative
          ? path.resolve(
              repositoryRoot,
              path.dirname(source),
              decodeURIComponent(relative),
            )
          : path.join(repositoryRoot, source);
        target = path
          .relative(repositoryRoot, candidate)
          .split(path.sep)
          .join("/");
        if (target.startsWith("..")) continue;
        if ((await fs.stat(candidate).catch(() => undefined))?.isDirectory()) {
          if (!hash) continue;
          target = path.posix.join(target, "README.md");
        }
      }
      if (target.startsWith("docs/protocol/")) protocolLinks++;
      if (source.startsWith("plans/")) planLinks++;
      const exists = await fs
        .stat(path.join(repositoryRoot, target))
        .catch(() => undefined);
      if (!exists?.isFile()) {
        failures.push(`${source} -> ${destination}: missing file`);
        continue;
      }
      if (
        hash &&
        target.endsWith(".md") &&
        !anchors(await read(target)).has(decodeURIComponent(hash))
      )
        failures.push(`${source} -> ${destination}: missing anchor`);
    }
  }
  assertLinkCoverage(failures, {
    "protocol links": protocolLinks,
    ...(tracksPlans ? { "plan links": planLinks } : {}),
    "site route links": routeLinks,
  });
});

test("follow-up paths in Related and Previous examples fields resolve", async () => {
  const failures: string[] = [];
  let references = 0;
  for (const source of markdown) {
    for (const target of followUpPaths(await readTokens(source))) {
      references++;
      const exists = await fs
        .stat(path.join(repositoryRoot, target))
        .catch(() => undefined);
      if (!exists?.isFile())
        failures.push(`${source} -> ${target}: missing follow-up item`);
    }
  }
  assertLinkCoverage(
    failures,
    tracksFollowUps ? { "follow-up paths": references } : {},
  );
});

function assertLinkCoverage(
  failures: readonly string[],
  counts: Readonly<Record<string, number>>,
): void {
  assert.deepEqual(failures, []);
  for (const [kind, count] of Object.entries(counts)) {
    assert.ok(count > 0, `only ${count} ${kind} checked`);
  }
}
