# Local heap growth gains missed the build template

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the heap growth follow-up of #662 on branch
  `calummoore/sidecar-heap-growth-follow-up-577u`, which did not merge. On
  2026-12-02 Cal kept the factor 1.5, because neither measured variant passed
  his template check.
- **Location:**
  - `crates/mokly-sidecar/src/process_environment.rs:7` and line 9, the doc
    comment and the value of `HEAP_GROWTH_PERCENT`, the percent that each
    sidecar of `build` and `publish` requests.
  - `crates/mokly-cli/src/render_runtime.rs:103`, the call
    `.with_heap_growth(one_shot)` in `Services::with_profile`.
  - `packages/mokly/src/sidecar/heap_growth.ts:18`, `configureHeapGrowth`,
    which sets the V8 flag in the sidecar.
  - `docs/protocol/mokly-sidecar-memory.md:40-56`, the requirement and its
    decision.
- **Reason:** The next step needs runs on the build template, which the user
  schedules and runs.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** a Node process under `packages/mokly/src/sidecar` that
    renders the JavaScript entries of a catalogue for the Rust core.
  - **Heap growth factor:** the factor by which V8 raises the heap limit of a
    sidecar after a full garbage collection.
  - **Build template:** the E2B sandbox template `mokly-build-v11`, with 4
    vCPU and 8 GiB, that runs cloud builds.
  - **Workspace machine:** the machine of one agent workspace, with 4 vCPU and
    7.9 GiB, where the local runs ran.
  - **Lowest MemAvailable:** the lowest `MemAvailable` value of
    `/proc/meminfo` for the whole machine during a run.
- **Background:**
  - Every run here builds the catalogue of Conductive PR #709, a pull request
    of the repository `Firna-AI/conductive`, at commit `fa86dd8b1`.
  - Since #662, `build` and `publish` recycle a sidecar only when its
    resident memory passes 1 GiB. Their sidecars request a fixed heap growth
    factor of 1.5 through `MOKLY_HEAP_GROWTH_PERCENT=50`. Without the request,
    V8, the JavaScript engine of Node, uses an adaptive factor that can reach
    four. Serve, the long-running development server of Mokly, keeps its
    recycle after 500 renders and V8's adaptive growth.
  - #662 chose 1.5 from one untimed local build with each factor, on `main`
    `41d89192c`:
    - Factor 2.0: 1,041.6 s, a peak of 6,442 MiB, and a lowest MemAvailable
      of 210 MiB. Its four sidecars no longer restarted, and each stayed at
      about 0.8 GiB. Other jobs ran on the machine during part of this build.
    - Factor 1.5: 993.9 s, a peak of 5,906 MiB, and 339 MiB.
    - `main`: 1,155.0 s, a peak of 5,963 MiB, and 422 MiB.
  - Before #665, timed local runs showed a cost of the factor 1.5. Each run
    was one `mokly build --base 9d94cdcc --debug-timings` of Conductive PR
    #709. `main` `0af02ed9a` took 957 s. The product code of #662,
    `cf81af16a`, took 1,118 s with the factor 1.5 and 809 s without the
    request. In the output phase, a screen render took 42.9 ms on `main`,
    72.0 ms with 1.5, and 44.9 ms without the request.
  - Only the request differed between the last two runs. So the fixed factor
    made the renders slower. The likely mechanism is more frequent garbage
    collection in long-lived sidecars with large heaps. No run measured the
    garbage collection time.
  - #665 (`3205652bf`) made the sidecar renders cheaper. On the build
    template, `main` with #665 took 481 s (32.8 %) less than `main` without
    it.
  - Then timed local runs measured the policies on the sidecar code of #665,
    `c3edec1e2`. They used the same command and catalogue on one workspace
    machine.
    - The arm "main + #665" is `main` `0af02ed9a`, before #662, with the
      package code of #665.
    - The other arms use the core of #662, `cf81af16a`.
    - The 1.75 and 2.0 arms forced the factor in the sidecar bundle. The
      adaptive arm removed the request.
    - The peak is the memory peak of the control group of the build. The
      last column gives the lowest value of all runs of the arm.

    | Arm             | Runs | Wall time of each run | Median | Highest peak | Lowest MemAvailable |
    | --------------- | ---- | --------------------- | ------ | ------------ | ------------------- |
    | main + #665     | 1    | 621 s                 | 621 s  | 5,984 MiB    | 686 MiB             |
    | factor 1.5      | 1    | 540 s                 | 540 s  | 5,984 MiB    | 622 MiB             |
    | factor 1.75     | 3    | 448, 473, 489 s       | 473 s  | 6,091 MiB    | 701 MiB             |
    | factor 2.0      | 3    | 484, 571, 500 s       | 500 s  | 6,178 MiB    | 609 MiB             |
    | adaptive growth | 2    | 459, 470 s            | 465 s  | 6,272 MiB    | 592 MiB             |

  - The median phase times of these local runs, in seconds:

    | Phase         | 1.75  | 2.0   | adaptive |
    | ------------- | ----- | ----- | -------- |
    | head capture  | 55.6  | 54.9  | 57.8     |
    | base capture  | 56.1  | 56.0  | 56.6     |
    | compare views | 66.7  | 83.3  | 74.2     |
    | output stage  | 256.2 | 280.4 | 242.8    |

  - Cal leads the performance work of this repository. His template check
    of 2026-12-02 measured three arms:
    - `main` `3205652bf`, with the factor 1.5.
    - Commit `0a6331433`, with the factor 1.75.
    - Commit `41d13951a`, without the request, so with adaptive growth.
    - Both commits are on the branch
      `calummoore/sidecar-heap-growth-follow-up-577u`, on top of `3205652bf`.
    - Cal built the core and the `mokly/dist` of each arm. Each of three
      sandboxes ran untimed `mokly build --base 9d94cdcc` of Conductive PR
      #709 once for each arm, in a rotating order. A digest of the output
      files compared the outputs.
    - The table gives whole seconds. Cal computed the changes and the means
      from unrounded times, so a change can differ by 0.1 % from the whole
      seconds.

    | Sandbox | Order               | 1.5     | 1.75             | adaptive         | Lowest MemAvailable (1.5 / 1.75 / adaptive) |
    | ------- | ------------------- | ------- | ---------------- | ---------------- | ------------------------------------------- |
    | 1       | 1.5, 1.75, adaptive | 821 s   | 825 s (+0.4 %)   | 865 s (+5.3 %)   | 1,349 / 1,120 / 968 MiB                     |
    | 2       | 1.75, adaptive, 1.5 | 1,077 s | 1,112 s (+3.2 %) | 1,064 s (−1.3 %) | 1,422 / 1,258 / 858 MiB                     |
    | 3       | adaptive, 1.5, 1.75 | 820 s   | 879 s (+7.2 %)   | 864 s (+5.4 %)   | 1,289 / 1,215 / 904 MiB                     |

  - The results of the template check:
    - The factor 1.75 was 32 s slower on the mean, or +3.6 % as the mean of
      the three pair changes. It was never shorter. Its lowest MemAvailable
      was 156 MiB lower on the mean.
    - Adaptive growth was 25 s slower on the mean, or +3.1 % as the mean of
      the three pair changes. It was shorter in 1 of 3 pairs. Its lowest
      MemAvailable was 443 MiB lower on the mean.
    - The output digests were equal in all arms.
  - Cal's bars for each variant against `main`:
    - The mean is at least 3 % shorter.
    - Every pair is shorter.
    - The output digest is equal.
    - The peak use is at most 2 % higher. The peak use is 7,956 MiB minus
      the lowest MemAvailable. `docs/ops/build-template.md:599` records
      7,956 MiB as the memory of the template.
    - The lowest MemAvailable is at most 200 MiB lower.
  - Neither variant passed, so the factor 1.5 stays. Cal wrote that adaptive
    growth "also breaks the memory rules".
  - Cal's messages do not say whether the memory bars apply to each pair, to
    the mean, or to the lowest run. His report gives the means. The memory
    changes of each pair, from the table above:

    | Sandbox | 1.75: MemAvailable | 1.75: peak use | adaptive: MemAvailable | adaptive: peak use |
    | ------- | ------------------ | -------------- | ---------------------- | ------------------ |
    | 1       | −229 MiB           | +3.5 %         | −381 MiB               | +5.8 %             |
    | 2       | −164 MiB           | +2.5 %         | −564 MiB               | +8.6 %             |
    | 3       | −74 MiB            | +1.1 %         | −385 MiB               | +5.8 %             |
    | mean    | −156 MiB           | +2.4 %         | −443 MiB               | +6.7 %             |

  - The peak use is 7,956 MiB minus the lowest MemAvailable, so the two
    memory bars measure one change. 2 % of the peak use of `main` is about
    132 MiB, so the 2 % bar decides on any shared basis. The factor 1.75
    misses that bar on the mean, in two pairs, and on the lowest run.
  - On 2026-12-03 Cal gave a rule for every performance change. He gave it in
    the instructions of the performance work, not in this repository. It
    measures interleaved pairs of untimed builds against `main`. The peak use
    stays within 2 % of `main` on the mean of the pairs. The lowest
    MemAvailable stays within 200 MiB of `main` in each pair.
  - Under that rule, the factor 1.75 fails both memory bars. Its peak use is
    2.4 % higher on the mean. Its lowest MemAvailable is 229 MiB lower in
    sandbox 1. Adaptive growth fails both bars too: its peak use is 6.7 %
    higher on the mean, and its lowest MemAvailable is 381 to 564 MiB lower in
    each pair.
  - These differences between the two machines are unchecked candidates for
    the disagreement:
    - The local 1.5 arm had one run. The machine spent 1,263 s of user CPU
      time in it. Seven of the eight runs of 1.75, 2.0, and adaptive growth
      used 991 to 1,118 s. The eighth, a 2.0 run with host noise, used
      1,273 s.
    - The local runs used `--debug-timings`. The template runs did not.
    - Each local run had a lowest MemAvailable of 592 to 854 MiB. The
      template runs had 858 to 1,422 MiB.
    - Other processes on the workspace machine swapped out 4,653 to 105,644
      pages during each local run.
  - Every run of this item captured the head side and the base side before it
    compared them. Since 2026-12-03, a build with Changes runs the view pass of
    `docs/protocol/mokly-build-pass.md` instead. In the view pass, each view
    goes through its base read, its head read, its comparison, and its writes.
  - Every run of this item let the core use transparent huge pages, the 2 MiB
    pages that mimalloc asks Linux for. Since 2026-12-03, the core turns them
    off at its start on Linux, and a valid `MIMALLOC_ALLOW_THP` value in the
    environment keeps priority, so `MIMALLOC_ALLOW_THP=1` keeps them on.
- **Problem:** The local runs ranked adaptive growth (median 465 s) and the
  factor 1.75 (median 473 s) before the factor 1.5 (540 s). The template
  ranked both after 1.5. No run measured why the two machines disagree.
- **Impact if no action:** Builds keep the policy that the template ranked
  fastest before the view pass. A later change of a sidecar memory policy
  that relies on local timed runs can again cost a template check with no
  gain.
- **Root question:** What must a branch measure next to find a heap growth
  policy that is faster than the factor 1.5 on the build template?
- **Options:**
  - **A.** Measure nothing more, and keep the factor 1.5, the fastest of the
    three measured policies on the template. Cost: the reason for the
    disagreement stays unknown, and no smaller factor gets a check. Each
    ranking of this item comes from builds that captured both sides, with
    transparent huge pages on. No run ranked the policies on the view pass
    with huge pages off. Effort: Small.
  - **B.** Run a template check of the factor 1.25 against 1.5, with both
    arms in each of three sandboxes.
    - The product commit sets `HEAP_GROWTH_PERCENT` to `"25"`. It also
      changes the doc comment at
      `crates/mokly-sidecar/src/process_environment.rs:7`, the text at
      `crates/mokly-sidecar/README.md:313-314`, and the three tests that pin
      `"50"`: `crates/mokly-sidecar/src/_tests_/process_environment_tests.rs:113`,
      `crates/mokly-sidecar/tests/process_factory_environment_tests.rs:37`,
      and `crates/mokly-cli/tests/changes_support/command_profile_tests.rs:89`.
    - Risk: the diagnosis before #665 predicts that a smaller factor is
      slower, because V8 collects more often.
    - Effort: Medium.
  - **C.** First find why the two machines disagree.
    - Write a probe outside the product: a Node preload module in
      `NODE_OPTIONS`, which `NodeFactory` passes on to each sidecar. The
      probe writes each process start, its role, and its running total of
      `gc` performance entries to one file for each process. The role tells
      a sidecar from a PostCSS child, which inherits `NODE_OPTIONS` too. The
      preload also runs in the watchdog thread of each process, so it writes
      only when `isMainThread` is true.
    - Run the factor 1.5 and adaptive growth on the template and on a
      workspace machine. Run each arm three times in a rotating order, in
      both modes: with `--debug-timings` and without it.
    - In both modes, record a timestamp for each line that the build writes
      to stdout. Mokly writes each line at once
      (`crates/mokly-cli/src/terminal.rs:23-27`), so the timestamps mark the
      same phase boundaries in both modes, the writing phase included.
    - `--debug-timings` forces plain output
      (`crates/mokly-cli/src/one_shot/mode.rs:29-31`). An untimed run prints
      the same plain lines only in plain mode: with `MOKLY_OUTPUT=plain`, in
      `CI`, or without a terminal, and without `MOKLY_OUTPUT=rich` and
      `MOKLY_PROGRESS=redraw` (`crates/mokly-cli/src/output.rs:19-31`,
      `crates/mokly-cli/src/one_shot/mode.rs:32-36`).
    - Compare the wall times, the intervals between those lines, the garbage
      collection totals, and the sidecar starts in both modes. Plain output
      prints durations only for loading the configuration, for rendering the
      catalogue, and one total for the whole comparison. Its step lines carry
      no duration (`crates/mokly-cli/src/one_shot/phases.rs:60-75`), and the
      last phase, writing, prints no end line
      (`crates/mokly-cli/src/static_build.rs:198`,
      `crates/mokly-cli/src/one_shot_summary.rs:14`).
    - Compare the phase times and the render times only in the timed runs,
      because Mokly writes no timing records without `--debug-timings`. The
      runs above timed the head capture, the base capture, the view
      comparison, and the output stage. A build with Changes now runs the
      view pass, so compare its base preparation, its view pass, and its
      output stage instead. A build without Changes now runs the view pass
      with no base side and keeps no head capture, so compare its
      `output.views` span and its output stage.
    - Cost: a probe script outside the product, and template time for two
      arms, two modes, and three runs. Effort: Medium.
- **Left out:**
  - The V8 option `--trace-gc`, because V8 prints its trace to file
    descriptor 1, which carries the responses of the sidecar.
  - The factor 2.0, because the template ranked the larger factor 1.75 after
    1.5, and the local runs ranked 2.0 after 1.75.
  - A heap limit, because a render that needs more heap would fail where it
    works today. A limit near the live heap also makes V8 collect without
    pause.
  - The 500-render rule in `build` and `publish`, because a build of 13,736
    views restarted about 100 sidecars whose memory stayed bounded. Each
    restart repeats `describe`, the sidecar request that evaluates the
    catalogue bundle, and loses compiled code.
- **Wider fix:** None. No code change can stop two machines from ranking a
  policy differently. Cal already measured #662, #665, and both variants of
  this item on the template before each decision.
- **Previous examples:** The local runs of #662 also disagreed with the
  template. On the workspace machine, the product code of #662, `cf81af16a`,
  took 937.7 s in one untimed build, and `main` `0af02ed9a` took 879.1 s. On
  the template, #662 was 281 s (15.2 %) faster than `main` `0af02ed9a` on the
  mean, in 3 of 3 pairs.
- **Related:**
  - [default-sidecar-count.md](./default-sidecar-count.md): the same cause.
    The sidecars hold most of the memory at the lowest point of a build, and
    a larger heap growth factor lowers that point.
  - [sidecar-file-name-convention.md](./sidecar-file-name-convention.md): the
    same code. Its options B, C, and E rename `heap_growth.ts`, which
    **Location** names.
  - [sidecar-heap-growth-startup-untested.md](./sidecar-heap-growth-startup-untested.md):
    the same code. A startup test of that item would pin the requested
    percent, which option B here changes. Neither item waits for the other.
  - [postcss-probes-external-reads-environment.md](./postcss-probes-external-reads-environment.md):
    the same code. `crates/mokly-sidecar/src/process_environment.rs` builds
    the sidecar environment that both items cite. The heap growth request
    adds a variable to it for `build` and `publish` only. So the environment
    digest of option B there differs between `build` and Serve.
  - [measurement-workload-proof-count.md](./measurement-workload-proof-count.md):
    the same measurement rule. It records Cal's rule of 2026-12-03, which says
    how the memory bars of this item apply. That item asks whether a
    measurement must show that its workload runs the changed code. Neither
    item waits for the other.
  - [graph-preparation-compiles-roots-twice.md](./graph-preparation-compiles-roots-twice.md):
    the same measurement rule. It records the memory bars of 2026-12-03 for
    its own options. Neither item waits for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same measurement rule. Its option B must pass Cal's rule of
    2026-12-03, which that item copies. Neither item waits for the other.
  - `plans/follow-ups/view-pass-end-peak-memory.md`: the same sidecar memory. The sidecars of the view pass live through the whole pass, and the heap growth factor sets how fast they grow toward the recycle limit.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same phases and spans. Its work prints the progress lines and emits the timing records that Cal chose for builds with Changes on 2026-12-04: four phases, and one pass span, `output.views`. Option C here times the plain phase lines and splits the timed build into the base preparation, the view pass, and the output stage, so a run before that work and a run after it do not compare the same parts. Neither item waits for the other.
- **Recommendation:** C. It shows which mechanism decides on the template
  before a branch spends a template check on B, whose effect the earlier
  diagnosis contradicts.
- **Action:** ask the user, because C needs runs on the build template that
  only the user schedules.
