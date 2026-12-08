# Connect prints no safety banner for members

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-07, from the "Later work" section of the Mokly connect plan, on the branch `calummoore/mokly-connect-m13-main-merge-and-high-gk1b`.
- **Location:** The section "Output" at `docs/protocol/mokly-connect.md:136-195`, which has no banner, and the section "Ends" at `:197-218`. `Lines` at `crates/mokly-cli/src/connect/lines.rs:105-157`, which writes each line of `connect`, with `Lines::status` at `:153-156`. `Services::run` at `crates/mokly-cli/src/connect/run.rs:98`, which calls `Services::session` at `:114`. `Services::session` exchanges the code at `:153`, before the link opens.
- **Reason:** Decision 180 of 2026-12-04 limits v1 to Mokly's own E2B sandboxes with Claude, so no member reads the terminal of `connect` yet.

- **Terms:**
  - **`mokly connect`:** the hidden command of the MIT `mokly` CLI that links a checkout to a host, starts `mokly serve`, and runs the agent runner.
  - **Member's own machine:** a computer of a project member, such as a laptop or a server, that runs `mokly connect` itself.
  - **Session host:** the part of Mokly Cloud that serves the live screens of a connected checkout to the readers of the app.
- **Background:**
  - Decision 180, Cal, 2026-12-04, sets the direction of v1. In his words: "for v1, lets only support using our own cloud sandboxes (which will use connect - which will function like serve over the remote) later we will enable support for running locally, and running connect yourself", and "we can just support claude for now".
  - Design call D18 of the Mokly connect plan, 2026-12-02: `connect` warns that the agent runs commands as this user with no approval prompts. It says that Ctrl-C ends the session, and it recommends a container.
  - Design call D10, 2026-12-02: other project members view the screens of a connected session through the session host. `connect` prints that members can view them.
  - The design of 2026-12-02 for the banner: before the link opens, `connect` prints four facts. Then it prints the agent lines and the address of the session.
    - The agent runs commands as this user with no approval prompts.
    - A container is safer.
    - Members of the project can read the session and its screens.
    - Ctrl-C ends the session.
  - That design also named an end after 30 minutes with no turn and nobody in the panel, from decision 31 C. Decision 175 C of 2026-12-04 removed that end, so the banner does not name it.
  - Decision 175 C also says that no session ends.
  - The section "Ends" of `docs/protocol/mokly-connect.md`, at lines 199-205, gives the signals. On `SIGINT`, `SIGTERM` or `SIGHUP`, `connect` sends its goodbye, stops each agent process and serve, and exits with status 0.
  - So Ctrl-C stops `connect` and ends its link, not a session. The banner says that.
  - Today `connect` prints plain lines on stdout: the `serve`, `agent`, `branch`, `linked`, `reconnecting` and `ended by the host` lines. It prints warnings on stderr, in the form `! {message}` in plain mode.
  - No line tells the member about the risks of the agent.
  - `connect` names no host, by design call D1 of 2026-12-02. Each fact of the banner is also true in a Mokly sandbox.
  - `docs/protocol/mokly-connect.md` has 250 lines, its cap.
- **Task:**
  - Print the banner before the link opens, in each output mode.
  - Print it as warning lines on stderr, because D18 calls the banner a warning.
  - State the banner lines in the section "Output" of `docs/protocol/mokly-connect.md`. Move text off the page before you add to it.
  - Test the banner lines, and their place before the `linked` line.
- **Impact if no action:** A member starts an agent that runs commands as the member's user with no approval prompts, and no line says so.
- **Needs:** The later work for members' own machines.
- **Done when:** `connect` prints the banner before the link opens, and `docs/protocol/mokly-connect.md` states it.
- **Related:**
  - `plans/follow-ups/connect-member-link.md`: the banner prints before the member's link of that item opens. It tells the member that project members can read the session.
  - `plans/follow-ups/connect-members-guide.md`: the guide explains the facts of the banner.
  - `plans/follow-ups/connect-agent-version-rule.md`: both items add lines to the section "Output" of `docs/protocol/mokly-connect.md`, and the `agent` lines follow the banner.
  - `plans/follow-ups/connect-codex-agent.md`: both items add lines to the same section "Output", on a page at its cap of 250 lines.
  - `plans/follow-ups/connect-refusal-names-no-wsl.md`: a weak link. Both items add text to `docs/protocol/mokly-connect.md`, which is at its cap of 250 lines.
  - The plan orchestrator's call of 2026-12-08 on the deleted item `connect-start-loads-work-tree-code.md`, option G, a design call that Cal can reverse, under his rule of 2026-12-08 that a question about work not yet on `origin/main` is a fix or a design call, not a question for him: the program that starts `connect` starts it from a folder outside the work tree with an absolute `--config`, passes only absolute `PATH`, `LD_` and `DYLD_` entries, none inside the work tree, and a branch sandbox starts it right after the clone, before the install; the section "Secrets" of `docs/protocol/mokly-connect.md` states these start rules. A weak link: these start rules took the last free lines of the same page, which now has 250 lines, its cap.
  - `plans/follow-ups/connect-secrets-readable-in-proc.md`: a weak link, the same page, at its cap of 250 lines. Its option C changes the input that the section "Secrets" of `docs/protocol/mokly-connect.md` states, and its recommended option A states a new limit on the same page.
  - `plans/follow-ups/connect-shared-machine-subscription.md`: a weak link. The banner could name the rule for the logins of a shared machine that that item chooses.
  - `plans/follow-ups/short-secrets-garble-fixed-terminal-words.md`: the same code. The banner prints fixed warning lines through the writers of `crates/mokly-cli/src/connect/lines.rs`, which options E and F there change.
  - `plans/follow-ups/connect-accept-warning-not-in-list.md`: the same page and the same output. Both items add lines to the section "Output" of `docs/protocol/mokly-connect.md`, which has 250 lines, its cap. Its option C makes one typed list of the warnings that `connect` writes itself, which would hold the banner lines.

Source: [the "Later work" section](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L1990-L2025) and [decision 180](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L96-L101) of the Mokly connect plan at commit `b653d205a`, with [design call D10](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L930-L931), [design call D18](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L948-L950) and [decision 175 C](https://github.com/mokly-ai/mokly/blob/b653d205a6a1b65f3fec701583b5ef259cb6d4a4/plans/mokly-connect.md?plain=1#L87-L90), and [the banner before v1](https://github.com/mokly-ai/mokly/blob/6000e269bf17511734432f3bea96abbb7806cc99/plans/mokly-connect.md?plain=1#L365-L370) at commit `6000e269b`.
