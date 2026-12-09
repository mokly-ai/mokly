# Serve fetches families it already holds

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/smaller-json-milestone-7-family-files-jxf1`: the blocked wider fix D of review finding 104, with options C and D of its check. The orchestrator asked it as user item 21 on 2026-12-02. Options A, B and C stand for options A, C and D of finding 104. The review fix applied option A.
- **Location:** `packages/viewer/src/shell/data_loading.ts:122-189`, `packages/viewer/src/shell/data_commit.ts:105-131`, `packages/viewer/src/shell/data_reuse.ts:93-107`, `docs/protocol/mokly-shell-delivery.md:154-171`, and `docs/protocol/mokly-shell-fences.md:58-59`.
- **Reason:** The repeated fetch costs a few milliseconds of each Serve refresh and changes no format, so the choice of the refresh rule can wait for the user after the merge.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Serve, publication and `revision`:** Serve is `mokly serve`, the development server. Each publication sends the viewer a new state and raises the `revision` number by one.
  - **Family file and held file:** a family file holds the details of a parent entry and all its variants. A held file is a family file that the viewer keeps after it loads it.
  - **`detailId`:** the content id of a family file. It is the SHA-256 of the file's canonical JSON with `detailId` zeroed and `revision` set to `0`, under `docs/protocol/mokly-catalogue-serialization.md:72-78`.
  - **Fence:** the checks that link a fetched detail file to the catalogue index before the viewer uses it. For a family file, they check the `revision`, the `detailId`, the identity, and the `path` and `kind` through `matchesEntry` at `packages/viewer/src/catalogue/detail_fences.ts:108-110`.
  - **Refresh rule:** the rule at `docs/protocol/mokly-shell-delivery.md:154-171`, with one `revision` at line 158, that each publication fetches the index and the route's detail files again, all with one `revision`.
  - **Held-file rule:** the sentence at `docs/protocol/mokly-shell-fences.md:58-59`, in Fetch And Fences: "Held files stay installed when a new index lists the same `detailId`; a current family file also keeps its `revision`."
  - **Record position:** a number in a view or in a record of a family file that names one record of the file's record table.
- **Background:**
  - At each publication, the viewer reads the index again. Then `loadRefresh` at `packages/viewer/src/shell/data_loading.ts:122-189` requests and parses each family file of the open page again, at lines 138-161. It also checks each file with the fence there.
  - The refresh rule requires this. The shell fetches the index and the current route's detail files, and it requires one `revision` on all of them.
  - A review fix of 2026-12-02, commit `af84622d8`, added one reuse. When the `detailId` did not change, the viewer reuses the decoded entries of the held file, at lines 168-184. `reuseDetailFile` at `packages/viewer/src/shell/data_reuse.ts:93-107` gives them the new `revision`.
  - The hash that gives the `detailId` sets the `detailId` field to zeros and `revision` to `0`. So an equal `detailId` proves equal content. `docs/protocol/mokly-shell-delivery.md:146-147` says that a family whose content does not change keeps its `detailId` and its bytes, apart from `revision`.
  - `withIndex` at `packages/viewer/src/shell/data_commit.ts:105-131` keeps a held family file only when its `revision` equals the new one, at lines 113-116. So it drops each held family file that the refresh did not fetch, also when its `detailId` did not change. A return to that family then loads it again. The test at `packages/viewer/tests/data_commit.test.ts:57` requires this.
  - A static catalogue keeps its files for the page's lifetime, and a static build writes `revision: 0`. So only Serve changes under each option.
  - One source edit gives about five publications. A traced edit of 2026-11-22 on the mokly-cloud catalogue made five index requests, at 0, 216, 353, 719 and 883 ms. `plans/follow-ups/viewer-refresh-next-cut.md` records that trace.
  - On 2026-12-02, Node 24.21.0 on a 4-core AMD EPYC machine parsed a synthetic family file of 1.95 MB. The file has 4,000 instance records and 80 views of 2,000 positions. This command builds it and prints the median of 21 parses:

    ```sh
    node -e '
    const hex = (n) => n.toString(16).padStart(64, "0");
    const instances = Array.from({ length: 4000 }, (_, i) => ({
      key: hex(i),
      id: `i${i}`,
      componentId: "ui/button",
      owner: { kind: "root" },
      order: i,
      props: { label: ["string", `Item ${i}`], tone: ["string", "neutral"] },
      propsKey: hex(i + 9e6),
    }));
    const views = Array.from({ length: 80 }, (_, k) => ({
      viewport: "desktop",
      colorScheme: "light",
      documentKey: hex(k),
      usage: {
        status: "ready",
        instances: Array.from({ length: 2000 }, (_, i) => (i * 7 + k) % 4000),
        slots: [],
        ranges: [],
      },
    }));
    const text = JSON.stringify({ records: { instances, slots: [], ranges: [] }, entries: [{ views }] });
    const times = [];
    for (let run = 0; run < 21; run += 1) {
      const start = performance.now();
      JSON.parse(text);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    console.log(`${(text.length / 1e6).toFixed(2)} MB, median ${times[10].toFixed(1)} ms`);
    '
    ```

  - On a quiet machine, two runs gave medians of about 3.4 ms and 3.8 ms. Six other runs on the same kind of machine gave medians of 5.1 to 7.0 ms, while other work of unknown load ran on it. So the parse time depends on the load of the machine.
  - The synthetic file has the record shape of entry detail 5 before commit `29c8dd012` of 2026-12-08: each instance record holds `key`, `order` and `propsKey`. Its owner `{ kind: "root" }` matches no format, because an owner is `{ "kind": "entry" }` or an instance, under `DetailInputOwner` at `crates/mokly-model/src/public_detail_file.rs:153-161`. Entry detail 4 on `main` has no record table at all: each view holds its instance records inline. A file of entry detail 5 today stores none of the three fields, so the measured parse times overstate the parse of a current file with the same records. Its decode then computes the keys, as the **Wider fix** says.
- **Problem:** Each publication still requests and parses each unchanged family file of the open page. It also drops the other held family files whose content did not change.
- **Impact if no action:** Each edit in Serve repeats one request, one parse and one fence check for each family of the open page, about five times. When the `detailId` is equal, the viewer reuses the held file and does not decode it again, at `packages/viewer/src/shell/data_loading.ts:173-180`. Each parse of the synthetic file above, in the record shape of entry detail 5 before `29c8dd012`, took a median of 3.4 to 3.8 ms on a quiet machine. Under load, it took 5.1 to 7.0 ms.
- **Root question:** What should a Serve refresh do with a family whose content the viewer already holds?
- **Options:**
  - **A.** Keep only the reuse of decoded entries that the review fix added. Cost: each publication still requests, parses and checks each unchanged family file of the open page, as the Impact says. Effort: Small.
  - **B.** Request only the family files that the viewer does not hold, or whose `detailId` in the new index differs from the held file. Keep each unchanged file with the new `revision`, which `reuseDetailFile` already applies. Effort: Medium.
    - This changes the refresh rule.
    - Add a test beside `a refresh adopts the index and the route's details at the message revision`, at `packages/viewer/tests/data_loading.test.ts:111`.
    - The test checks that a publication that keeps the `detailId` of a held family file requests no detail file.
  - **C.** B, and keep each held family file across publications in `withIndex`. Effort: Medium.
    - A held family file then stays while the new index lists its `detailId`, and it takes the new `revision`.
    - This also changes the held-file rule. Its new words can be: "Held files stay installed while a new index lists the same `detailId`. A held current family file then takes the `revision` of the new index."
    - Serve then keeps the families of visited pages until they change, as a static catalogue does.
    - Cost: the viewer keeps each visited family in memory until it changes, and a family file can be up to 64 MiB.
- **Left out:**
  - Moving the decode to a background worker still repeats the work.
  - A request that sends the held `detailId` to Serve needs a Serve change, and C needs no request at all.
  - A cache of parsed files keeps a second copy and still checks and decodes each file.
  - A decode only when a view first renders, in place of a decode at load. A bad record position then fails during the render, which fails the whole catalogue, not one page.
  - A list of changed families in each publication message changes the Serve contract, and the index already lists the `detailId` of each family.
- **Wider fix:** C. It decides before the request, so it skips all later work for an unchanged family. That includes work that a later change adds. For example, since commit `29c8dd012` of 2026-12-08, files of entry detail 5 store no keys. Each viewer decode in `packages/viewer/src/catalogue/detail_reader.ts` computes a SHA-256 key for each instance and slot record and a `propsKey` for each instance record, through `packages/viewer/src/components/keys.ts`.
- **Previous examples:** `10800cee9`, #483 of 2026-11-23, kept unchanged data across Serve refreshes.
- **Related:**
  - [viewer-refresh-next-cut.md](./viewer-refresh-next-cut.md): the same class. It weighs the remaining viewer work of a Serve refresh, and its choice waits for a new measurement on `main`. The request and the parse that B and C remove are part of that work.
  - [kept-file-rule-misstated.md](./kept-file-rule-misstated.md): the same code and options that overlap. Option C here is option B there. The answer here decides what the fence page must say about held family files. Under option D there, a held file stays while the fence still accepts it. C here then needs one stated exception. A held family file takes the new `revision`, so the `revision` check of the fence keeps it.
  - [refresh-restart-refetches-files.md](./refresh-restart-refetches-files.md): the same function, `loadRefresh` in `packages/viewer/src/shell/data_loading.ts`. B and C here change which files a refresh requests. Its recommended option C changes what a restart fetches again. A restart then keeps the first index and each fetched file that the new route still needs. Its option B, applied on 2026-12-02, changed when a refresh restarts. The change that lands second adapts.
  - [record-position-text-rule.md](./record-position-text-rule.md): a weak link, the same page at other lines. Its option D gives the Fail-Closed row at `docs/protocol/mokly-shell-fences.md:82` the term "a position that names no record". Neither item waits for the other.
  - [route-failure-drops-decoder-message.md](./route-failure-drops-decoder-message.md): the same code. Its option B gives the failed outcome of `loadRefresh` in `packages/viewer/src/shell/data_loading.ts` a cause. The branch that lands second adapts. Neither item waits for the other.
- **Recommendation:** C. An equal `detailId` proves equal content, so C removes all refresh work for each unchanged family, also when a reader returns to it.
- **Action:** decide after merge, because B and C change the refresh rule of `docs/protocol/mokly-shell-delivery.md`, and C also changes the held-file rule of `docs/protocol/mokly-shell-fences.md`, both requirements on `main` that no user answer covers.
