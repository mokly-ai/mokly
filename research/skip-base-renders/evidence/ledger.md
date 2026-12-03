# Ledger: skip base renders research (workspace yAru04bb)

Task: research only. Can `mokly build`/`mokly publish` with Changes skip the
base render of a view whose inputs did not change? What proof makes it safe?
Sender: orchestrator session Q77f5IVK (workspace Kr6Wp3g7), Cal.

## Steps
- [x] Read AGENTS.md, decisions-and-findings, delegating, models, rust skills.
- [ ] Read key code: document key computation (mokly-graph planning/graph/types).
- [ ] Read protocol docs on base, comparison capture, reuse.
- [ ] Set up Conductive #709 checkout + Mokly 0.25.1+ install.
- [ ] Measure: dump document keys of both sides, diff key components.
- [ ] Inventory render inputs (closure, env, time, random).
- [ ] Count renders per phase on #709.
- [ ] Determinism checks on #709 and examples/basic.
- [ ] Read 449 plan (remote-render-cache.md) and #671.
- [ ] Write options; options check by fresh Opus max agent.
- [ ] Send report to orchestrator.

## Notes
- origin/main = 56c586ed0 (after #674, #668). Package version 0.25.1.

## Facts (2026-12-03, run 1 = research core of main 56c586ed0 + key dumps, cold, --debug-timings)
- Setup: /home/user/work/c709 at fa86dd8b1, npm ci, Mokly 0.25.1 (worktree /home/user/work/mokly-keys,
  research patch uncommitted; core target /home/user/work/target-keys). Harness scripts in scripts/.
- run1: 1,044 s wall (debug timings + dumps), exit 0, 11,645 files, min MemAvailable 1,599 MiB, swap 286 MiB.
- Base dependency tier 1. Environment settings equal on both sides (repository_roots ".").
- Document keys: 4,140 of 6,868 routes equal across sides; 2,728 differ ONLY in the JS render input keys.
- Render input keys: 395 of 664 exporters equal; 269 differ because their closure reaches 6 changed/added
  modules (workspaceLinks.ts, web-links.ts, previews.ts, preview-launch.ts, app-page.ts, tool-address.ts).
  Shared digest, environment, renderer closure (457 modules), bindings: equal.
- Renders (sidecar fragments) run1: head capture 6,868 H; base-tree early 4,759 B; base capture 2,386 B;
  compare-views 3,346 B + 2,106 H; output.stage 5,882 H + 3,832 B. Total 29,179 (H 14,856, B 14,323).
- output.stage composes 5,882 base docs (3,832 sidecar renders) in write_before or write_embedded — cause TBD
  (run2 dump "writebefore").
- Subagent inventory saved in subagent-render-inputs.md.

## Facts (run2 and checks)
- run2: research core + route attribution + NODE_OPTIONS probe, 703 s, exit 0. Same key equality (4,140).
  Renders by key class in run2-renders-by-key.txt. Base equal-key 7,848; base moved-key 6,750; head 14,856.
- output.stage base renders = projection_inputs.rs:39 base usage reads (writer dump: all 6,868 skip path).
- Both captures keep 986 views (268 MB each); compare-views: 6,868 unchanged, 986 admitted.
- Keys vs bytes: #709 0 counterexamples (4,140 equal-key byte-equal; 2,728 moved-key byte-equal).
  examples/basic --base HEAD: 720/720 keys equal, all byte-equal. With 2 edits: 205 equal keys, 0 unequal bytes.
- Determinism: examples/basic 5 builds identical (repeat, --sidecars 1, TZ, LANG). #709 head-only under
  TZ=Pacific/Auckland + LANG=de_DE.UTF-8: 7,504 generated files byte-identical to run2.
- Probe: consumer code reads locale (toLocaleString ~102k, localeCompare 938, Intl 71), TZ at one site;
  no Date.now/new Date/Math.random/crypto/file reads.
- Store persistence identity differs head vs base (also with identical sources) -> no cross-side store share.
- Conductive last 150 merged PRs: 26 add/delete/rename entry files; 16 touch manifests/renderer/config;
  63 touch no head-bundle module, mockup file, or manifest (approx).
- 0.25.1 vs main: only 7 sidecar render files differ (#674); key code identical.

## Steps done
- [x] Key code read; dumps; renders per phase; inventory (subagent); probes; examples/basic; env run.
- [x] report-draft.md, items-draft.md written. Options check agent launched (Opus, max).
- [ ] Apply options check; send report to orchestrator session Q77f5IVK.

## Options check and send (2026-12-03 ~02:50 UTC)
- Options check (Opus max): refuted "key covers every supported input" (base starts empty observed stores,
  runtime.rs:161-186,221-222). Item 1 B now keeps base closure work. Added fragment-sharing option, projection
  structural fix (input changes in comparison), store item -> Performance. Saved in options-check.md.
- Transcript search: zero-equal claim = workspace 467 cache-hit inference on core 08d1344de; no key code change
  since 41d89192c. E2B item dropped -> design call.
- Final report: final-report.md (items 1-2 open; 3 -> 435/460; 4 -> 449). Sent to orchestrator Q77f5IVK.
- Sent final report to Q77f5IVK (message 9_nxCJai..., queued into its running turn).
- Cleanup: no active units; build outputs and run caches deleted; dumps (/home/user/work/dumps), the
  research worktree (/home/user/work/mokly-keys), and the research core binary kept for follow-ups.

## Task 2: make the research permanent (2026-12-03)
- Orchestrator: item 1 -> Cal item 25 (orchestrator recommends A + item 14 E, else B); item 2 waits; item 3 ->
  workspace 501 (do not record); item 4 -> fix after merge, option A.
- Research branch calummoore/research-key-dump-u6oz pushed at e369e5641 (patch + scripts + README), no PR.
- Follow-up items: equal-key-base-views-render.md, entry-changes-move-every-javascript-key.md,
  side-specific-render-store-identity.md; Related/Left-out updates in 4 existing items.
- Fresh item check (Opus max): problems in 6/7; all fixed (item-check.md). Prettier + link test pass.
- Commit e4dd74d6b on calummoore/conductive-skip-base-renders-research-u6oz; PR #679 opened; link + SHA sent.
- CI: ci-wait.sh with 5-minute poll (ci-wait.log).
- Orchestrator: identity rule change needs no decision; added its reason to option A. Commit 9def512dc pushed;
  new head sent. CI watch restarted for 9def512dc (ci-wait-2.log).
- CI 9def512dc: CI, Site, Pull Request Title, Preview (pull_request) success; Preview (pull_request_target)
  startup_failure, unrelated (workflow file issue from main; same on every recent PR). Result sent.
- main moved to 4db352f82 (#677): no overlap with the items or their citations and links.
