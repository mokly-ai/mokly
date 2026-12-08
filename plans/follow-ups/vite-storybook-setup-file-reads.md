# Vite input rules omit Storybook setup file reads

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 3. The
  finding check of finding 95 found it outside the scope.
- **Location:**
  - `docs/protocol/mokly-vite-adapter-inputs.md:25` to line 29
    ([Inputs And Serve](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve):
    "for each Storybook folder whose Storybook setup ..."), the inputs
    of a Storybook setup in the section "Inputs And Serve".
  - The same page, line 87 to line 92 of the same section, the decision on
    the other reads of a setup.
  - `packages/mokly/src/sidecar/storybook-vite-files.ts:59` to line 95, the
    `fs.readFileSync` wrapper that records each synchronous read of the setup
    load.
  - `packages/mokly/src/sidecar/storybook-vite.ts:72`, where
    `withStorybookFiles` wraps the whole load of the Storybook setup. The
    preset load is part of it.
  - The same file, line 167 to line 170, where the load returns the records
    as the inputs of `main.*`.
  - `packages/mokly/src/sidecar/vite-setup-input.ts:12`, `ConfigReads`, the
    record of the setup reads.
- **Reason:** Commit `aed444f46` of 2026-11-28 wrote the wrapper before the
  reviewed diff, and each fix edits files outside that diff.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Vite adapter:** Mokly's compile path that compiles JavaScript and
    transforms stylesheets through the project's own Vite setup.
  - **Storybook setup:** Storybook's merged Vite setup of a Storybook folder.
    Mokly loads it with Storybook's preset loader under the Vite adapter.
  - **Setup input:** A file whose change causes a rebuild, loads the setup
    again, and moves the render input key of each entry that the setup
    compiles.
  - **`rebuild` rule:** A `watch.rules` entry with the `rebuild` action.
- **Background:**
  - The section "Inputs And Serve" of
    `docs/protocol/mokly-vite-adapter-inputs.md` lists the setup inputs. For
    a Storybook setup, it names these files:
    - The `main.*` file and its other candidate names.
    - The files that `main.*` imports.
    - The preset modules that Storybook's preset loader loads.
    - The `.env` files that Storybook's env loader can read.
  - The same section holds a decision. The PostCSS config candidates are
    inputs without a watch rule, and a `rebuild` rule makes each other file
    that the setup reads an input. A record of every file that the setup
    reads was rejected, because Vite reads some files in native code, and
    the record then misses them.
  - During the load of a Storybook setup, Mokly replaces `fs.readFileSync`.
    The wrapper records the digest of each file that the load reads with
    plain options. The file must be inside the repository or a dependency
    directory.
  - The wrapper skips each file whose name is `.env` or starts with `.env.`,
    in any folder. Each other record is a setup input.
  - So a file that a preset reads with `fs.readFileSync`, such as a JSON data
    file, is a setup input without a `rebuild` rule. The list does not name
    it, and the decision says that such a file needs a rule.
  - On 2026-11-30, the review fix of the same branch made
    `docs/protocol/mokly-storybook-main.md` link this section for the Vite
    reads of `main.*`. These are the load of a Storybook setup, and a
    framework lookup that reuses that load. That page holds no input rule for
    these reads.
- **Problem:** The code makes the synchronous file reads of a Storybook setup
  load into setup inputs. The input list of the Vite adapter does not name
  them, and its decision says that other setup reads need a `rebuild` rule.
- **Impact if no action:** A reader of the protocol cannot tell which edits
  load a Storybook setup again. A maintainer can remove the record as a
  defect, and Serve then keeps an old setup after such an edit.
- **Root question:** Which files that the load of a Storybook setup reads are
  setup inputs without a `rebuild` rule?
- **Options:**
  - **A.** Name these reads in the input list. Effort: Small.
    - A file that the load of a Storybook setup reads with `fs.readFileSync`
      is a setup input.
    - The file must be inside the repository or a dependency directory.
    - The exception is each file whose name is `.env` or starts with `.env.`.
    - Limit the decision to the reads that Mokly does not record.
  - **B.** Remove the record of these reads. Then only the listed inputs and
    the `rebuild` rules load a Storybook setup again, as the decision says.
    Cost: an edit of a data file that a preset reads then needs a `rebuild`
    rule, or Serve keeps the old setup. Effort: Small.
  - **C.** Record every file read of the setup load, opens and links
    included, as the reads of `main.*` before discovery do. Name that
    coverage in the list. Cost: more wrappers in the load, and the native
    reads of Vite stay outside the record. Effort: Large.
- **Left out:** Change nothing. The list and the code then disagree, and a
  reader cannot tell which side is right.
- **Wider fix:** None. The `documentation` skill already requires the input
  page to match the code. C widens the record, but it does not keep the page
  true.
- **Previous examples:** On 2026-11-30, review round 3 of the same branch
  found that `docs/protocol/mokly-storybook-main.md` promised file opens as
  inputs of the Vite reads of `main.*`. The fix sent those reads to the
  section "Inputs And Serve".
- **Related:**
  - `plans/follow-ups/storybook-preset-outside-roots.md`: the same section
    and the same list of Storybook setup inputs. That item decides how Mokly
    names and watches a preset file outside the roots. This item decides
    which reads inside the roots are inputs. Neither waits for the other.
  - `plans/follow-ups/vite-setup-read-time-evidence.md`: the same record of
    setup reads. Its option C keeps one read-time digest for each setup
    input. The wrapper of this item already takes its digest at the read.
    Neither waits for the other.
  - `plans/follow-ups/vite-static-build-input-evidence.md`: the same setup
    inputs. That item decides how a static build checks the Vite inputs. If
    this item keeps these reads as setup inputs, that check covers them too.
    Neither waits for the other.
  - `plans/follow-ups/storybook-main-read-coverage.md`: the same coverage
    question for the reads of `main.*` before discovery. Its option B gives
    those reads the `rebuild` route of the Vite setup. Neither waits for the
    other.
  - [nextjs-dotenv-other-node-env.md](./nextjs-dotenv-other-node-env.md): the
    same Storybook bullet of the inputs page and the same read wrapper, which
    skips each `.env*` read. That item decides which dotenv files of a Storybook
    setup are inputs. One edit of the bullet can serve both items.
- **Recommendation:** A. The page then states what the code does, and Serve
  keeps the reloads that authors get today.
- **Action:** ask the user, because A narrows the decision of
  `docs/protocol/mokly-vite-adapter-inputs.md` that other setup reads need a
  `rebuild` rule, and no user decision covers that change.
