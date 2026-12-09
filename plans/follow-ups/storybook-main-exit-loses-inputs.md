# A `main.*` worker exit loses the read inputs

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 5. It is the wider fix C of the finding check, which the branch
  split off its direct fix. It also holds the problem that the check found
  in `packages/mokly/src/sidecar/load-storybook-main.ts`, where a worker
  exit loses every input.
- **Location:**
  - `packages/mokly/src/sidecar/load-storybook-main.ts:77`, where `loadMain`
    turns a rejected `runMain` into `inputs: new Map()`, and `:81`, where it
    adds the Storybook manifest.
  - `packages/mokly/src/sidecar/load-storybook-main.ts:92`, `runMain`, which
    waits for one message, an `error` event, or an `exit` event of the
    worker.
  - `packages/mokly/src/sidecar/storybook-main-worker.ts:56`, `read`, which
    records the reads of the load and returns the result, and `:224`, where
    the worker posts that result.
  - `packages/mokly/src/sidecar/storybook-main.ts`, `readStorybook`, which
    goes on after a failed optional load and adds `main.*` itself.
  - `packages/mokly/src/sidecar/storybook-inputs.ts`, `StorybookInputs` and
    `observeStorybookInput`, the shape of the load inputs.
  - `tests/storybook_links.test.ts:236`, the Serve test of a failed load
    that the branch added.
- **Reason:** The fix adds a message type between the sidecar and its
  `main.*` worker, beyond the error reply fix of the branch that found it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`main.*`:** The Storybook configuration file of a Storybook folder.
    Mokly runs it in a worker thread with Storybook's loader.
  - **Optional read:** A read of `main.*` that serves only the story links of
    a root with `dir` and `url`. When its load fails, the root's files take
    their ids with no matching `stories` entry, with no error.
  - **Load inputs:** The repository files that the load of `main.*` read,
    with their digests. Serve watches them, and static verification checks
    their digests before Mokly installs generated output.
- **Background:**
  - The section "Storybook Ids" of `docs/protocol/mokly-storybook-links.md`
    gives a rule for Serve. An edit of `main.*`, or of a local file that its
    load reads, updates the Storybook ids.
  - `loadMain` runs the load in a worker thread through `runMain`. The
    worker keeps Storybook's TypeScript loader and the module cache of the
    configuration local to one read.
  - The worker records the modules that the load resolves and the files that
    it reads. Its `read` function returns the result with the inputs, and
    the worker posts it as one message. `runMain` resolves on that message,
    and it rejects on an `error` event or an `exit` event.
  - A worker ends before its reply when `main.*` calls `process.exit()`, or
    when it throws from a timer or a callback. `runMain` then rejects, and
    `loadMain` gives `inputs: new Map()`. It then adds only the Storybook
    manifest.
  - On an optional read, `readStorybook` goes on after the failed load, and
    it adds `main.*` itself. Every other file that the load read is lost.
  - Before the branch fix, the error reply of the worker also left out the
    whole-file reads, such as a `fs.promises.readFile` of a data file. On
    2026-11-28 the branch built both replies of the worker from one finished
    set of read evidence. The test "Serve restores a Storybook link when data
    read by a failed main is repaired" covers it.
  - A worker that ends without a reply still loses its reads.
- **Problem:** When the worker of an optional `main.*` load ends before its
  reply, the parent keeps none of the other files that the load read. Serve
  then does not watch them, and static verification does not check them.
- **Screenshot:** None, because nobody took a picture of the missing
  Storybook row in Serve after the data file is repaired.
- **Impact if no action:** An edit that repairs such a file does not bring
  the story links back until `main.*` changes or Serve restarts. A static
  build can install output whose inputs changed during the build.
- **Root question:** How does a failed optional `main.*` load report every
  file that it read, so that Serve and static verification keep their
  inputs?
- **Options:** The letters follow the options of the finding check on the
  source branch. The branch applied A, one set of read evidence for both
  replies of the worker. A and B are under **Left out**.
  - **C.** Make the parent own the load inputs. Effort: Medium.
    - The worker sends each read record to `runMain` when it observes it.
    - `runMain` keeps the records, and it builds the inputs on every
      outcome: the reply, an error reply, an `error` event, and an `exit`
      event.
    - Add a test beside the branch test in `tests/storybook_links.test.ts`.
      A `main.mjs` reads a local data file and then calls `process.exit(1)`.
      Serve must then watch that file, and an edit of it alone must bring
      the link back.
    - Cost: a new message type between the worker and its parent, and a
      test that the records sent before an exit reach the parent.
- **Left out:**
  - A, which the branch applied. A worker that ends without a reply sends no
    reply to build from.
  - B, which records each whole-file read in the input set of the worker as
    it happens. A worker exit still loses that set.
  - Watch the whole Storybook folder after such an exit. It misses data
    files outside the folder, and it reloads on unrelated edits.
  - Run the load in the sidecar thread without a worker. The worker keeps
    Storybook's TypeScript loader and module cache local to one read.
  - Only C keeps the inputs on every outcome, so the item has one option.
- **Wider fix:** C. Every outcome of the worker then carries the same
  inputs, because the parent holds them.
- **Previous examples:**
  - The error reply of the worker lost the whole-file reads until the branch
    fix of 2026-11-28.
  - `plans/follow-ups/storybook-main-read-coverage.md` records reads of
    `main.*` that no observer of the worker sees.
- **Related:**
  - `plans/follow-ups/storybook-main-read-coverage.md`: the same read
    records. That item decides which reads Mokly promises to track. This
    item makes each observed read reach the parent on every outcome.
    Neither waits for the other.
  - `plans/follow-ups/storybook-stories-function-not-read.md`: the same
    worker file. Its option B adds a load of Storybook's presets in the
    worker. C must also send the reads of that load to the parent.
  - `plans/follow-ups/storybook-main-selected-path.md`: the same worker
    code. Its options give the worker the selected path of `main.*`, and C
    changes the replies of the worker. The two changes do not conflict.
  - `plans/follow-ups/unused-main-candidate-fails-reads.md`: the same
    function, `readStorybook`. Its option D changes which main candidates the
    parent reads, and C here changes how the reads of the load reach the
    parent. They do not conflict.
  - `plans/follow-ups/sidecar-shutdown-keeps-esbuild.md`: a weak link,
    Storybook's TypeScript loader. A sidecar that loaded Storybook's merged
    Vite setup in its main thread stayed alive after its `shutdown` reply.
    This item keeps that loader in a worker for one read. The two fixes
    share no code.
  - `plans/follow-ups/storybook-discovery-reads-framework.md`: the same
    worker function, `read`. That item gives the worker request and result
    a `stories` variant and a `framework` variant. C here adds a message
    from the worker to its parent. The two changes do not conflict. Do both in one
    branch when both are open.
  - `plans/follow-ups/one-shot-esbuild-services-outside-compile.md`: a weak
    link, the same `runMain` worker and Storybook's TypeScript loader. Its
    option B checks whether the esbuild service of that loader ends with the
    worker. C here changes what the worker returns. The two fixes share no
    code.
- **Recommendation:** C. It keeps the load inputs on every outcome, also a
  worker exit, with one change in the parent.
- **Action:** fix after merge, apply C, because the defect needs a rare
  worker exit, and C changes the messages of the worker.
