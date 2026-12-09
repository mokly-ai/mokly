# The Windows refusal of connect names no WSL

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-07, from the "Later work" section of the Mokly connect plan, on the branch `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`: the WSL hint of the former item `connect-wsl-refusal-and-mac-proof.md`, which a fresh check of the new follow-up items split in two.
- **Location:** The summary and the hint of `connect-unsupported-platform` at `crates/mokly-cli/src/codes.rs:79-83`. The refusal at `crates/mokly-cli/src/entry_connect.rs:54-64` for a platform other than Unix, at `:76-78` for a Unix other than Linux and macOS, and its detail in `unsupported` at `:232-239`. The plain error line that `Style::error` writes through `plain_line` in `crates/mokly-cli/src/output.rs`, and `Style::error_with_recovery` in the same file, which `crates/mokly-cli/src/connect/exchange.rs:67-74` already uses. The section "Platforms" at `docs/protocol/mokly-connect.md:220-223`, the plain error rule at `docs/protocol/mokly-terminal-errors.md:46-47`, the row at `:137`, and the section "What This Crate Does" of `crates/mokly-cli/README.md:403-405`, the sentence that starts "On another platform".
- **Reason:** Decision 180 of 2026-12-04 limits v1 to Mokly's own E2B sandboxes, which run Linux, and no route gives a member a code, so no member has a reason to run `connect` on Windows yet.

- **Terms:**
  - **`mokly connect`:** the hidden command of the MIT `mokly` CLI that links a checkout to a host, starts `mokly serve`, and runs the agent runner.
  - **WSL:** the Windows Subsystem for Linux, which runs Linux programs on Windows.
  - **Member's own machine:** a computer of a project member, such as a laptop or a server, that runs `mokly connect` itself.
  - **Plain output:** the output mode of the CLI for automation, which a pipe, a nonempty `CI` or `MOKLY_OUTPUT=plain` selects, and in which each error is one line `[mokly/{code}] {message}`.
- **Background:**
  - Decision 180, Cal, 2026-12-04, sets the direction of v1. In his words: "for v1, lets only support using our own cloud sandboxes (which will use connect - which will function like serve over the remote) later we will enable support for running locally, and running connect yourself", and "we can just support claude for now".
  - Decision 1 G, 2026-11-26: one runner in every place, `Firna-AI/agent-runner`. It runs on Linux and macOS, not on Windows.
  - Design call D4 of the Mokly connect plan, 2026-12-02: the `mokly` binary embeds the runner on macOS and Linux. `connect` refuses to start on Windows, because agent-runner does not support Windows and publishes no releases.
  - The design of 2026-12-02 for Windows: `connect` refuses with a message that names WSL. On 2026-12-04, decision 180 moved this wording to the later work for members' own machines.
  - The npm package has a Windows binary in `packages/native-win32-x64-msvc`. So a Windows user can start `mokly connect` today and meet the refusal.
  - The refusal has the detail "mokly connect runs on Linux and macOS only.", the summary "Mokly connect does not run on this platform." and the hint "Run mokly connect on Linux or macOS." No text names WSL.
  - `unsupported` prints the refusal with `Style::error`. Rich output shows the summary, the detail and the hint.
  - Plain output shows only `[mokly/connect-unsupported-platform] mokly connect runs on Linux and macOS only.`, as `docs/protocol/mokly-terminal-errors.md:46-47` requires. So a new hint in `crates/mokly-cli/src/codes.rs` alone never reaches plain output.
  - `Style::error_with_recovery` keeps a recovery at the end of the plain line, and it shows the same text as the one hint of rich output. The refusal of `connect-unsupported-version` already prints its install command that way.
  - The same code covers both refusals: on Windows, and on a Unix other than Linux and macOS. So the hint must also fit the second one.
  - No test reads the text of this refusal.
  - Under WSL, the Linux binary of the package runs. `plans/follow-ups/connect-untested-on-wsl-and-mac.md` runs `connect` there once.
  - `docs/protocol/mokly-connect.md` has 250 lines, its cap. `docs/protocol/mokly-terminal-errors.md` has 199 lines.
  - One question of this task fails the decision test, so it is a design call of 2026-12-07, made when a fresh check of the new follow-up items found it:
    - `unsupported` prints the refusal with `Style::error_with_recovery`, with the new hint as its recovery, so that the plain line ends with the hint. The detail stays. Reason: the design of 2026-12-02 asks for a message that names WSL in every output, and `connect-unsupported-version` already keeps its recovery in the plain line in the same way. A detail that names WSL was not chosen, because rich output would then give WSL twice, in the detail and in the hint.
- **Task:**
  - Change the hint of `connect-unsupported-platform` in `crates/mokly-cli/src/codes.rs` to "Run mokly connect on Linux or macOS, or in WSL on Windows."
  - Print the refusal in `unsupported` with `Style::error_with_recovery`, by the design call of 2026-12-07. The plain line is then `[mokly/connect-unsupported-platform] mokly connect runs on Linux and macOS only. Run mokly connect on Linux or macOS, or in WSL on Windows.`
  - Give the row of `connect-unsupported-platform` at `docs/protocol/mokly-terminal-errors.md:135` the same hint. Add one sentence to that page: the plain line of `connect-unsupported-platform` ends with its hint.
  - Add one sentence to the section "Platforms" of `docs/protocol/mokly-connect.md`: the refusal tells the user to run the command in WSL on Windows.
  - Keep `docs/protocol/mokly-connect.md` at or below 250 lines with real text. The page has 250 lines, its cap, so move other text off it before you add the sentence. Do not join lines to stay under the cap.
  - Add one sentence to the section "What This Crate Does" of `crates/mokly-cli/README.md:403-405`, the sentence that starts "On another platform": the hint of the refusal names WSL, and `unsupported` keeps it in the plain line through `Style::error_with_recovery`.
  - Test the plain line and the rich output of the refusal.
- **Impact if no action:** A member on Windows learns of no way to run `connect`.
- **Needs:** Nothing. A Windows user can already start `mokly connect` and meet the refusal, so the change can land before the later work for members' own machines.
- **Done when:** In plain and in rich output, the refusal ends with the hint "Run mokly connect on Linux or macOS, or in WSL on Windows.", and a test checks both. `crates/mokly-cli/src/codes.rs` and the row of `docs/protocol/mokly-terminal-errors.md` give that hint. The section "Platforms" of `docs/protocol/mokly-connect.md` and `crates/mokly-cli/README.md` say that the refusal names WSL, and `docs/protocol/mokly-terminal-errors.md` says that its plain line ends with the hint.
- **Related:**
  - `plans/follow-ups/connect-untested-on-wsl-and-mac.md`: the other half of the former item. Its run under WSL shows that the path of the hint works.
  - `plans/follow-ups/connect-members-guide.md`: the guide names the platforms and the WSL hint.
  - `plans/follow-ups/connect-agent-version-rule.md`, `plans/follow-ups/connect-member-banner.md` and `plans/follow-ups/connect-codex-agent.md`: weak links. Each also adds text to `docs/protocol/mokly-connect.md`, which is at its cap of 250 lines.
  - `plans/follow-ups/connect-start-loads-work-tree-code.md` and `plans/follow-ups/connect-secrets-readable-in-proc.md`: weak links, the same page, at its cap of 250 lines. Options A, B, D, G and H of the first add a rule for hosts to the section "Secrets" of `docs/protocol/mokly-connect.md`. Option C of the second changes the input that the same section states, and its recommended option A states a new limit on the same page.
  - `plans/follow-ups/publish-directory-hint-misleads-system-services.md` and `plans/follow-ups/publish-private-directory-mode-unchecked.md`: weak links. Each changes another hint in the same table of `crates/mokly-cli/src/codes.rs` and `docs/protocol/mokly-terminal-errors.md`. The first quotes a plain line that ends with its recovery, the form that the hint here needs.

Source: [the "Later work" section](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L1990-L2025) and [decision 180](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L96-L101) of the Mokly connect plan at commit `b653d205a`, with [decision 1 G](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L64-L65) and [design call D4](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L916-L918), and [the Windows wording before v1](https://github.com/mokly-ai/mokly/blob/6000e269bf17511734432f3bea96abbb7806cc99/plans/mokly-connect.md?plain=1#L363-L364) at commit `6000e269b`.
