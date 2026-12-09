# Three branches moved follow-up line pointers

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from review finding 9 of the branch `calummoore/adding-new-workspace-not-possible-8n58`, its check, and the fresh check of its new items. Widened on 2026-12-09 from review finding 5 of round 2 of the branch `calummoore/build-esbuild-memory-after-config-parts-nfgj`, its check, and the fresh item check after it, which added the pointers that the config parts change moved.
- **Location:**
  - The pointers that the workspace creation branch moved: `plans/follow-ups/projects-panel-unused-workspace-id.md:6`, `plans/follow-ups/desktop-menu-installer-can-edit-after-set.md:7-11`, `plans/follow-ups/manage-members-shown-to-project-guests.md:16`, `plans/follow-ups/cloud-comparison-check-after-deploy.md:87`, `plans/follow-ups/real-phone-slug-keyboards-unverified.md:6`, `plans/follow-ups/desktop-release-before-layout-release.md:59`, `plans/follow-ups/viewer-projects-without-workspaces-lacks-mockup.md:6` and `:15`, `plans/follow-ups/write-done-runs-after-unmount.md:6`, `plans/follow-ups/suggestion-failure-moves-the-form.md:6`.
  - 62 of the 63 pointers that the idle esbuild service branch moved, on 76 item lines in 51 items under `plans/follow-ups/`: `bundle-file-parts-completed-per-reader.md:10`, `bundle-reply-resends-preparation.md:28`, `bundle-response-single-encoding.md:6`, `bundle-reuse-outcome-field.md:13` and `:31`, `configured-sidecar-storybook-term-unused.md:20`, `connect-members-guide.md:6`, `:38`, and `:55`, `connect-refusal-names-no-wsl.md:6` and `:36`, `connect-release-unpinned-in-session-template.md:10`, `connect-restart-meets-a-pending-state-save.md:10`, `entry-changes-move-every-javascript-key.md:63`, `evidence-metadata-fifo-open.md:65`, `graph-preparation-compiles-roots-twice.md:29` and `:161`, `heap-growth-gains-missed-template.md:199`, `installed-module-watch-paths.md:23`, `:27`, `:69`, and `:88`, `jsconfig-resolution-input.md:69`, `marked-reuse-link-retarget.md:13` and `:53`, `nextjs-vite-config-root.md:53`, `nextjs-vite-global-window.md:23`, `ordered-stream-jobs-skip-cancel-check.md:172`, `pool-tests-assert-worker-double-values.md:11`, `postcss-records-keyed-by-text-prefix.md:17`, `postcss-source-handoff.md:14` and `:73`, `preparation-passes-skip-cancel-check.md:54`, `prepare-only-describe.md:11` and `:13`, `private-archive-links-unmarked.md:6` and `:15`, `purge-delay-switch-after-replaced-changes.md:13` and `:92`, `rejected-link-refresh-drops-bundle-reuse.md:17`, `repeat-bundle-resets-story-setup.md:7`, `runner-pin-adds-unmaintained-yaml-parser.md:7`, `scheduler-defaults-hide-missing-forwards.md:55`, `serve-editor-files-disk-cache.md:13` and `:65`, `serve-head-reads-base-renders.md:7` and `:8`, `serve-keeps-stale-dependency-usage.md:17`, `serve-plan-record-start-cost.md:22` and `:87`, `session-error-handler-null-params.md:8`, `sidecar-diagnostic-text-conversion.md:23` and `:25`, `sidecar-heap-growth-startup-untested.md:10`, `standalone-css-misses-single-folder-probe.md:6`, `story-parent-order-storybook-index.md:6` and `:33`, `story-ref-ambiguity-rule.md:6` and `:49`, `storybook-preset-outside-roots.md:91`, `storybook-setup-before-describe.md:6`, `storybook-setup-failure-process-replacement.md:6`, `stream-forwarders-untested.md:17`, `:67`, and `:163`, `two-decoders-for-tagged-props.md:6` and `:28`, `unknown-restored-generation-error.md:9` and `:11`, `vite-lazy-css-order.md:94`, `vite-recipe-shared-module-copies.md:43` and `:45`, `vite-server-close-failures.md:24` and `:28`, `vite-setup-read-time-evidence.md:50`, and `vite-tailwind-source-edit-reload.md:79`.
  - The pointers with no full path that the same branch moved, about 27 in 18 items. Examples: `plans/follow-ups/stream-forwarders-untested.md:17` and `:165`, and `plans/follow-ups/mixed-postcss-parts-compile-serially.md:23`.
  - The 125 pointers in 70 items that the config parts change, #789, moved, which the command under **Problem** lists with the `main` commits `b561a50c6` and `d18f307dc`.
- **Reason:** The workspace creation branch found its pointers after both of its review fix rounds, and the idle esbuild service branch and the config parts change moved their pointers in items outside their diffs, so one later branch re-anchors all of them together.
- **Category:** Process.

- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item under `plans/follow-ups/` that names a place in the code or a doc.
  - **Code pointer:** a line pointer into a source file, such as `packages/mokly/src/sidecar/session.ts:157`.
  - **Doc pointer:** a line pointer into a `README.md`, a page under `docs/`, or `plans/README.md`.
  - **Merge base:** the `main` commit that a branch merged last. The review diff of the branch starts there.
- **Background:**
  - Follow-up items name places as line pointers. A change that adds or removes lines above a cited place moves that place, and the pointer then leads to other text.
  - The workspace creation branch, `calummoore/adding-new-workspace-not-possible-8n58`, changed `menu.ts`, `lifecycle.ts`, `projects.tsx`, `create-workspace-screen.tsx`, `product-accounts-and-roles.md` and the desktop README, and its merge of `main` collapsed an import in `panel-host.tsx`. One of its pointers below was already wrong on `origin/main`. On 2026-12-04 the switcher keys branch, `calummoore/switcher-key-footer-and-no-search-focus-em5e` (#707), fixed the pointers of `switcher-offers-setup-on-private-free.md` and `panel-wait-parity-test.md` that this item listed.
  - The idle esbuild service branch, `calummoore/build-esbuild-memory-after-config-parts-nfgj`, added lines to 15 files that many items cite. Its first review fix round re-anchored only the pointers that the branch itself wrote under `plans/`.
  - `main` at `4eb670d7f` (#786) changed three of these 15 files again: `crates/mokly-cli/README.md`, `crates/mokly-cli/src/render_runtime.rs`, and `crates/mokly-sidecar/README.md`. So a fix reads each target at the commit of the fixing branch, not at `06d2e4a6e`.
  - A code pointer can carry the name of the function, type, method, or `case` label that holds the cited line. A README paragraph has no such name. Commit `6b314c153` of #789 put a section link and the opening words of the rule beside 186 protocol pointers. No remote branch holds that commit. The form of doc pointers is the open question of `follow-up-protocol-pointers-by-section.md`.
  - A symbol must come from a read of the code. On 2026-12-09 the first fix round of the idle esbuild service branch named "the `case "shutdown"` of `Session.call`" in `sidecar-shutdown-keeps-esbuild.md`. That case is in `Session.dispatch`, which `Session.call` calls. `vite-server-close-failures.md:24` cites the same `shutdown` request.
- **Problem:** These pointers cite lines that no longer hold the named code or text.
  - The workspace creation branch. The values are the lines at commit `fa672a172`. No remote branch holds that commit, and pull request #686 holds it:
    - `projects-panel-unused-workspace-id.md:6`: `panel-host.tsx:89-91` is now `:86-88` (the `onCreateProject` prop).
    - `desktop-menu-installer-can-edit-after-set.md:7-11`: `menu.ts:23` is now `:81` (`installMenu`), `lifecycle.ts:109` is now `:113`, `menu.test.ts:38` is now `:40-41`, and `packages/desktop/README.md:272` is now `:274-277`. `main.ts:152` did not move.
    - `manage-members-shown-to-project-guests.md:16`: `product-accounts-and-roles.md:134` is now `:137`.
    - `cloud-comparison-check-after-deploy.md:87`: `product-accounts-and-roles.md:150-153` is now `:153-156`.
    - `real-phone-slug-keyboards-unverified.md:6`: `create-workspace-screen.tsx:33` is now `:39` (the slug field).
    - `desktop-release-before-layout-release.md:59`: `packages/desktop/README.md:175-187` is now `:178-189`.
    - `viewer-projects-without-workspaces-lacks-mockup.md:6` and `:15`: `projects.tsx:133` ("No workspaces yet") is now `:242`, and the range `:122-141` is now about `:239-243`. Wrong on `origin/main` too.
    - `write-done-runs-after-unmount.md:6`: `create-workspace-screen.tsx:128` is now `:137`.
    - `suggestion-failure-moves-the-form.md:6`: the app range `:110-126` is now `:119-135`, and the mockup range `:102-109` is now `:112-119`.
  - The idle esbuild service branch. On 2026-12-09 round 2 of its review compared the pointers that it moved:
    - The method: take each full-path `path:line` or `path:line-line` code span in a follow-up item that the branch did not change, where the path is a file that the branch changed. Compare the cited lines at the merge base `3a7df65c5` and at the head `06d2e4a6e`, with whitespace ignored. This command, run from the repository root with the two commits as `BASE` and `HEAD`, prints one line for each span that differs: the item, its line, and the span.

      ```sh
      python3 -I - BASE HEAD <<'EOF'
      import re, subprocess, sys
      base, head = sys.argv[1:3]
      def git(*args):
          return subprocess.run(["git", *args], capture_output=True, text=True).stdout
      changed = set(git("diff", "--name-only", base, head).split())
      items = [p for p in git("ls-tree", "-r", "--name-only", head, "plans/follow-ups/").split()
               if p.endswith(".md") and p not in changed]
      span = re.compile(r"`([A-Za-z0-9_./@-]+):(\d+)(?:-(\d+))?`")
      def cited(rev, path, a, b):
          return [re.sub(r"\s+", "", x) for x in git("show", f"{rev}:{path}").split("\n")[a - 1 : b]]
      for item in items:
          for number, line in enumerate(git("show", f"{head}:{item}").split("\n"), 1):
              for m in span.finditer(line):
                  path, a = m.group(1), int(m.group(2))
                  b = int(m.group(3) or a)
                  if path in changed and cited(base, path, a, b) != cited(head, path, a, b):
                      print(f"{item}:{number} {m.group(0)}")
      EOF
      ```

    - A pointer is one distinct span in one item. Only the branch `calummoore/build-esbuild-memory-after-config-parts-nfgj` holds `06d2e4a6e` and `8787ab16c`. Main squash-merges, so after the merge only the pull request of that branch holds them. The **Location** lists the item lines, so the fix does not need these commits.
    - The result: 79 spans differ, on 77 item lines. They are 63 pointers in 52 items, into 15 files. At `8787ab16c`, before the first fix round, the same method gave 60 pointers in 50 items.
    - The largest groups are `packages/mokly/src/sidecar/session.ts` (10 pointers), `crates/mokly-render/src/bundle_attempt.rs` (10), `packages/mokly/src/sidecar/README.md` (9), and `crates/mokly-cli/README.md` (8). 41 are code pointers, and 22 are doc pointers into READMEs and `plans/README.md`.
    - Example: `bundle-reply-resends-preparation.md:28` cites `session.ts:157`. That line held `this.generations.set(generation.id, generation);` and now holds `} catch (error) {`.
    - The list is a lower bound. The method misses a bare `:213-216` or "and line 142" after a full path. A rough count finds about 27 more in 18 items. `stream-forwarders-untested.md:17` and `:165` cite `render_runtime.rs:213-216`, whose text now starts at line 214. `mixed-postcss-parts-compile-serially.md:23` cites `crates/mokly-render/README.md:655-657`, whose text now starts at line 661.
    - Some pointers were already wrong at `3a7df65c5`. `vite-server-close-failures.md:24` cites `session.ts:259-264` for the `shutdown` request, which was at line 277. `session-error-handler-null-params.md:8` cites `session.ts:52` for the error handler of `Session.call`. At that commit `Session.call` started at line 57, and its `catch` was at line 74. `installed-module-watch-paths.md:23` cites `bundle_attempt.rs:115`, a blank line. So the fix finds each target from the words of its item, not from the old line.
    - `nextjs-vite-config-root.md:53` ties its pointer to commit `3d4b495db` on purpose, so its line does not move, and D does not re-anchor it. No remote branch or tag holds `3d4b495db`. Pull request #618 holds it, so GitHub still shows it, but a fresh clone lacks it. So D puts the opening words of the cited text beside that pointer, as for each doc pointer.
    - Later on 2026-12-09 the same branch rewrote the sentence of `follow-up-protocol-pointers-by-section.md` that holds the 63rd pointer, `crates/mokly-cli/README.md:705`. That sentence now gives the pointer as history, with the current line beside it, so the **Location** leaves it out.
    - `jsconfig-resolution-input.md` and `marked-reuse-link-retarget.md` also hold pointers that `folder-evidence-line-pointers.md` records, at other lines.
  - The config parts change, #789. It merged into `main` as the squash commit `d18f307dc`, whose parent is `b561a50c6`:
    - Before it merged, it changed 150 files under `plans/follow-ups/`.
    - The command above with `b561a50c6` and `d18f307dc` gives 154 spans that differ, on 151 item lines. They are 125 pointers in 70 items, into 48 files. 141 of the spans are code pointers. Both commits are on `main`, so a rerun lists them at any time.
    - The item lines are those of `d18f307dc`. Six of the 70 items changed after that commit, so the fix finds their lines again. 13 of the 70 items also hold pointers of the idle esbuild service branch.
- **Screenshot:** None, because the problem is in plan text.
- **Impact if no action:** The agent that picks up an item reads the wrong code first and must search. A wrong pointer can also mislead the fix of its item.
- **Root question:** How do these items get true line pointers again after the code moved?
- **Options:**
  - **A.** Re-anchor each pointer above at the fixing branch's commit. Cost: the next move can break them again. Effort: Medium.
  - **B.** Apply A, and name the symbol beside each pointer, as the `onCreateProject` example above does. A reader then finds a moved target by its name. Cost: the lines can still drift, and a README paragraph has no symbol. Effort: Medium.
  - **C.** Replace each moved pointer with a permalink at the merge base of the branch that moved it, with the symbol beside it. The cited text then never moves. Cost: the reader sees the old lines and must find the current ones by the symbol, and the pointers that were already wrong keep their wrong lines. Effort: Large.
  - **D.** Read each target at the commit of the fixing branch. Re-anchor each code pointer, the 41 of the idle esbuild service branch and the code pointers of #789 among them, and put beside it its symbol, read from the code. Re-anchor each doc pointer, the 22 of the idle esbuild service branch and the four of the workspace creation branch, and put beside it the opening words of the cited text, as commit `6b314c153` did beside 186 protocol pointers. Take the link form of the doc pointers from the answer of `follow-up-protocol-pointers-by-section.md`. Also find the pointers that the method misses. Cost: the same reads as B, about 210 targets, and the doc pointers can change form once more after that answer. Effort: Large.
  - **E.** Replace each moved code pointer with its path and symbol, with no line. Cost: a pointer into a long function loses precision, and the **Location** slot of the item template asks for a line until `follow-up-code-pointer-symbols.md` changes that rule. Effort: Large.
- **Left out:**
  - Change nothing: it fails the goal.
  - A separate item for the pointers of #789: the fix reads the same kind of target in the same way, and 13 items hold pointers of both branches, so one item and one pass cost less.
  - A rule in the shared skills: a follow-up item applies no rule that needs the user. `follow-up-code-pointer-symbols.md` asks the user for a rule for code pointers, and `follow-up-protocol-pointers-by-section.md` asks for one for doc pointers.
  - A check that each cited line exists: a moved line usually still exists. Also, the `testing` skill allows no test of plans apart from the link check and a drift check of generated files.
- **Wider fix:** None in this item. The wider fix for code pointers is the open decision of `follow-up-code-pointer-symbols.md`, a symbol beside each code pointer as a rule of the shared `plans` skill. The `documentation` skill does not hold that rule, because it searches `plans/` only for a name that a change removes or renames.
- **Previous examples:** Commit `a41725b48`, which pull request #686 holds and no remote branch holds, corrected the install-step lines in `install-step-back-opens-new-workspace.md`. `folder-evidence-line-pointers.md` and its history list earlier cases. On 2026-12-08 round 1 of the review of the branch `calummoore/mokly-config-parts-jx9q` found 311 line pointers into code files that the branch changed, in 112 items that the branch did not edit, that led to other text at its reviewed commit `8678c062f`. The method: for each line pointer into such a code file, compare the text of the cited lines at the merge base `b561a50c6` with the text at the same lines at `8678c062f`, and count each pointer whose text differs. A rerun of that comparison lists the pointers. A later rerun at the same two commits counted 312 pointers in 112 items. That count is of spans into code files. No remote branch holds `8678c062f`, and pull request #789 holds it. #789 then changed 150 files under `plans/follow-ups/` before it merged, and the **Location** holds the pointers that stayed moved at its squash commit.
- **Related:**
  - `plans/follow-ups/folder-evidence-line-pointers.md`: the same class and the same fix for other items. Both items hold pointers in `jsconfig-resolution-input.md` and `marked-reuse-link-retarget.md`, at other lines. One branch can fix both and read each of these two items once.
  - `plans/follow-ups/follow-up-protocol-pointers-by-section.md`: the same class for protocol pointers, such as the two into `product-accounts-and-roles.md` above. Its answer can change how those two and the other doc pointers of D are written.
  - `plans/follow-ups/vite-items-stale-facts.md`: the same class and fix. Both items hold pointers in `evidence-metadata-fifo-open.md`, `vite-setup-read-time-evidence.md`, and `vite-tailwind-source-edit-reload.md`. One branch can fix both. Neither item waits for the other.
  - `plans/follow-ups/base-sidecar-index-items-stale-facts.md`: the same class and fix, stale pointers in other items. One branch can fix both. Neither item waits for the other.
  - `plans/follow-ups/closure-read-items-stale-facts.md`: the same item. Its **Location** holds `graph-preparation-compiles-roots-twice.md`, whose lines 29 and 161 are in the **Location** here. One branch can read that item once. Neither item waits for the other.
  - `plans/follow-ups/confined-inputs-line-references.md`: the same class, moved protocol pointers in one item. Neither item waits for the other.
  - `plans/follow-ups/follow-up-code-pointer-symbols.md`: the wider fix of this class, split off on 2026-12-09. It asks the user whether each code pointer carries a symbol as a rule of the shared `plans` skill. D here already puts a symbol beside each code pointer. Neither item waits for the other.
  - `plans/follow-ups/follow-up-text-errors-2026-12-03.md`: the same items. Both items hold pointers in `installed-module-watch-paths.md`, `storybook-preset-outside-roots.md`, `prepare-only-describe.md`, and `postcss-source-handoff.md`, at other lines. It also corrects three items that call the `documentation` skill the rule in force for moved code lines, or say that no item proposes a rule. One branch can fix both. Neither item waits for the other.
- **Recommendation:** D. It changed from B on 2026-12-09, because D does the work of B in a form that also fits the doc pointers, which have no symbol.
- **Action:** fix after merge, apply D, because the workspace creation branch found its pointers after both of its fix rounds, and the items of the idle esbuild service branch and of #789 are outside their diffs, so one later branch re-anchors them together with the 70 pointers that `folder-evidence-line-pointers.md` holds.
