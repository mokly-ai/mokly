# Site Content Boundaries

This page continues the [site README](../README.md). It gives the rules for
the documentation sections and the package guides, the fiction and the
ahead marks of the home and the pricing page, the gallery list, and the legal
documents.

`src/docs/sections.ts` fixes section ownership and order. Getting started,
Authoring, Catalogue, Continuous integration, CLI reference and Reference are
package-owned. Mokly Cloud and Review and edit are repository-owned Markdown
under `src/content/docs/`. A section cannot mix owners. Prefer one page per
concept, and keep each authored page under about 200 lines of Markdown.

The package guides must satisfy their own guide contract. The site expects
the 38 guides of the workspace `@mokly/mokly` package, validates strict
frontmatter and CommonMark, rejects MDX/JSX and broken destinations, and
requires install-version literals to equal the workspace package version.
Reference links to package source use the `v<version>` tag of that version.
A Mokly change that makes a statement of the repository-owned docs pages, the
docs landing, the home copy or the Terms stale fixes that statement in the
same change.
Reference publishes seven documents, including Catalogue upload exchange
between Catalogue upload and Catalogue navigation. Site and mockup membership
tests use the expected Reference list from the site docs contract. The mockup
suite also checks the complete depicted sidebar against the site.
Cloud-owned pages cite existing local protocol documents with HTML comments.
Package guides keep their authored links; `src/docs/guides.ts` validates
Reference destinations against the allowlist without rewriting them.
A root-relative link in a page under `src/content/` names a site route, such
as `/privacy/` or `/docs/ci/github-action/`, not a repository path. The
repository Markdown link test, `tests/markdown_links.test.ts`, fails the link
when the site has no route there. It checks the fragment against the
headings of the Markdown that the route renders.

Each docs page links its Markdown copy at `index.md` from the HTML head.
`/docs/index.md` and `/docs/llms.txt` hold the same index for coding agents.
`/docs/llms-full.txt` contains the full copies in tree order.
The copies come from the same page list as the tree, so a new page needs
no extra step. A copy leaves out frontmatter and the text of its HTML comments.
An empty comment marks where a comment block stood. The copy drops a standalone
comment that opens the body.
A root-relative link in a copy becomes an absolute URL on `SITE_ORIGIN`.
The [Markdown copies](../../../docs/protocol/cloud/site-docs.md#markdown-copies)
contract gives the format.

The home and the pricing page have Markdown copies at `/index.md` and
`/pricing/index.md`, which the index lists. They read the copy modules that
the pages render, `src/home.ts` and `src/components/pricing/`, so a copy change
reaches both in one edit. Every root of a demo-app drawing carries
`data-nosnippet`. [Site home copy](../../../docs/protocol/cloud/site-copy.md#markdown-copy)
and [Site pricing](../../../docs/protocol/cloud/site-pricing.md#markdown-copy)
give the rules.

The home page's demo app, `acme/storefront`, and the people of the design
file, Maya and Sam, are fiction, and they stay after go-live. Every claim
about Mokly stays real. The source rule of
[Public site](../../../docs/protocol/cloud/site.md#boundary) lets the site depict
comments, approvals, agent sessions and presence until go-live. Presence
inside a depicted Mokly screen, such as the Browse viewer, the comment thread
or the Edit window, counts as such a feature, and so does each named agent,
Claude and Codex.

Each drawing of such a feature carries a source comment that holds
`status: "ahead"` and the names of its features, so the search for the ahead
pages finds it too. The site mockups under
`docs/mockups/src/screens/design/site/` draw the same features, and each
mockup drawing carries the same mark as its site drawing. A template or JSX
block takes `{/* status: "ahead" (presence) */}` on the line above it. A
component that only draws the features, such as `AgentChat.astro`, takes
`// status: "ahead" (agent sessions, Claude)` in its frontmatter. Its mockup
module, such as `home/agent.tsx`, takes that line under its doc comment, and
a data entry takes that line above it. The names are `comments`,
`approvals`, `agent sessions`, `presence`, `Claude` and `Codex`. A person's
cursor outside a depicted Mokly screen, such as Maya's on the hero heading,
and the pricing questions are fiction of the design file, so they carry no
mark.

A group of the pricing comparison is a plan claim, not a drawing, so its mark
works the other way. A group in `src/components/pricing/compare-rows.ts`
whose features the product does not offer yet takes the typed field
`ahead: { features: ["agent sessions"], status: "ahead" }`. The page leaves a
marked group out, and a marked drawing stays on the page. The rows of a
marked group stay in the source and in its tests. The mockup's
`parts/pricing-data.ts` marks the same group with the comment line above its
entry and draws it. The Agents group keeps its mark until production runs
agent sessions. The change that turns them on keeps the mark. A later change
removes it, in the mockups and on the site, and so publishes the group, after
the configuration answer of production says `agentLogins: true` and
`branchSandboxes: true` and a branch run there, with a turn on Mokly credits,
passes. Reason: the site publishes each push to `main` at once, but
production runs that push later, and not at all when its promotion fails or
is off.

Before go-live, run the alignment pass of the ahead pages and the marks:

1. From the repository root, run
   `grep -rn 'status: "ahead"' apps/site/src docs/mockups/src/screens/design/site`.
2. Check each named feature against the deployed product. A named agent
   stays only when agent sessions support it.
3. Remove each drawing of a feature that did not ship, and the copy that
   names the feature, from the site mockups first, because they are the
   visual source of truth. Then remove them from the page and from
   [Site home copy](../../../docs/protocol/cloud/site-copy.md). Removing an
   agent from `src/components/people.ts`, or from the mockups'
   `parts/people.tsx`, makes the type check fail at each `person` that still
   names it.
4. Remove the mark of each drawing and each pricing group whose features
   all shipped, in the mockups and on the site.

The Pricing page states only the plan facts of
[Billing](../../../docs/protocol/cloud/billing.md),
[Billing plan gates](../../../docs/protocol/cloud/billing-plan-gates.md) and
[Agent usage](../../../docs/protocol/cloud/agent-usage.md).

The gallery lists real projects only under the
[consent rule](../../../docs/protocol/cloud/site.md#gallery). To list a
project:

1. Get the owner's agreement by email. Keep the email outside the repository.
2. Check that the project is public, that its default branch has a ready
   publication, and that its screens open in a browser with no account.
3. Add an entry to `gallery/projects.json`: the workspace and project slugs,
   the name, a summary of one sentence, the catalogue screen that the
   pictures show, and the date of the agreement as `YYYY-MM-DD`. Add no email
   address.
4. From `apps/site`, run
   `node scripts/gallery-pictures.mjs {workspace}/{project}={branch}`, with the
   default branch that the repository or its owner names. It captures only the
   projects that you name. Check that each
   picture shows invented data and no personal data, and get the owner's
   approval of the pictures.

When an owner asks to remove a project, delete its entry and its two pictures
in one change. When Mokly raises a catalogue format version, do step 2 again
for each listed project.

Terms, Privacy, Complaints and Security are Markdown documents under
`src/content/legal/`. Their effective dates, provider details, retention
statements and security claims stay aligned with the cloud protocols and
production runbooks. A change to what the site or the app keeps in the
browser also changes section 9 of `privacy.md`, and all four effective dates
move together. `src/legal.ts` owns their shared route and navigation
model; every policy route renders the same document layout: a page frame on
the canvas, labelled with its Markdown source such as `legal/terms.md`,
whose sheet holds the Legal kicker, the title, the effective date, the
Markdown body ruled into its sections and the links to the other three. The
404 page shares the layout in a frame labelled `404.html` and holds only its
heading.
