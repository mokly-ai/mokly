# Setup inputs miss Next.js production dotenv files

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 201, its option D, which the fix round split off.
- **Location:** `packages/mokly/src/sidecar/vite-working-env.ts:69-80`, the `storybook` method, which sets the accepted dotenv names at lines 70-72, and `:82-108`, the `observation` method. `packages/mokly/src/sidecar/storybook-vite-files.ts:69`, where the Storybook read wrapper skips each `.env*` read. `packages/mokly/src/sidecar/storybook-vite-adapters.ts:58-80`, the `refreshNextEnv` function. `node_modules/@next/env/dist/index.js`, version 16.4.6, the `loadEnvConfig` function. `crates/mokly-compare/src/base_vite_env.rs:60-98`, the Git inventory of the base. `docs/protocol/mokly-vite-adapter-inputs.md:20-24`, the Storybook bullet of section "Inputs And Serve", and `:125-134`, the env candidates of section "The Base Side". `tests/sidecar_vite_storybook_changes.test.ts:87` and `tests/vite_env_changes.test.ts:79`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option D changes the Storybook env input rule of `docs/protocol/mokly-vite-adapter-inputs.md`, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Dotenv file:** a file such as `.env.production` that supplies
    environment values. Vite, Storybook, and Next.js each read a set of them.
  - **Head and base:** the two sides of a comparison in Changes. The head is
    the working checkout. The base is the selected commit.
  - **Serve:** the watched Browse mode of Mokly. It rebuilds after an edit of
    an input, and it can keep a prepared base while the base stays current.
  - **Read hook:** the `ViteEnv` class in `vite-working-env.ts`. It observes
    each dotenv read of a setup, makes the file an input of the setup, and
    applies the base rules on the base side.
  - **`@storybook/nextjs-vite`:** the Storybook framework for Next.js under
    Vite. Its Vite plugin loads the Next.js dotenv files through `@next/env`.
- **Background:**
  - Under the Vite adapter, Mokly loads Storybook's merged setup for each
    Storybook folder. Under `@storybook/nextjs-vite`, Next.js loads dotenv
    files for the setup of each folder, under
    `docs/protocol/mokly-vite-adapter-storybook.md:78-81`.
  - `refreshNextEnv` calls `loadEnvConfig` of `@next/env` with `dev` set to
    `process.env.NODE_ENV === "development"`, at
    `storybook-vite-adapters.ts:70-79`.
  - `@next/env` 16.4.6 picks the mode `test` when `NODE_ENV` is `test`. It
    picks `development` when `dev` is true, and `production` in every other
    case. It reads `.env.{mode}.local`, `.env.local`, `.env.{mode}`, and
    `.env`, and it skips `.env.local` in the `test` mode.
  - Each Vite request sets an absent `NODE_ENV` to `development`, at
    `packages/mokly/src/sidecar/vite-setup-environment.ts:13-14`. An
    inherited value stays.
  - The inputs page makes "the `.env` files that Storybook's env loader can
    read" inputs of each Storybook folder, at lines 20-24. Lines 125-126 make
    each of them an env candidate of the base side.
  - The base applies three precedence rules to each env candidate, at lines
    131-134. A file that the base commit holds comes from the base commit. A
    file that only the Git index holds is absent. Each other file comes from
    the working tree.
  - During the Storybook setup, the read hook accepts the names `.env`,
    `.env.local`, `.env.{NODE_ENV}`, and `.env.{NODE_ENV}.local`, with
    `production` for an empty `NODE_ENV`, at `vite-working-env.ts:70-72`.
    It also accepts the four names of the Vite mode `development`, at lines
    56 and 91.
  - The hook observes only a file inside the source root or a dependency
    directory, at lines 93-94. A read with another name passes the hook
    unchanged.
  - The Storybook read wrapper records the other file reads of a Storybook
    setup as inputs, but it skips each `.env*` file, at
    `storybook-vite-files.ts:69`, because the read hook owns them.
  - Storybook's own env loader, `loadEnvs` of `storybook` 10.6.2, reads the
    same `NODE_ENV` names as the hook. So the hook is right for that loader.
  - On 2026-12-01 the branch applied option C below, in the commit
    `fix(changes): inventory mode dotenv files`. The Git inventory of the
    base now lists each tracked base path whose file name starts with
    `.env`, at `base_vite_env.rs:60-68`. It samples the Git index with one
    `:(glob)**/.env*` pathspec, at lines 85-98.
  - The source root of the base sidecar is a complete extraction of the base
    commit, under `docs/protocol/mokly-base-preparation.md:28-31`. A read
    that the hook does not observe reads the extraction directly.
- **Problem:** Under `NODE_ENV=staging`, or any value other than
  `development`, `test`, and `production`, Next.js reads `.env.production`
  and `.env.production.local`. The read hook accepts `.env.staging` and
  `.env.staging.local`, so it does not observe those reads:
  - On the head side, the two files are no inputs of the setup, so Serve
    does not rebuild after an edit of one of them.
  - On the base side, the precedence rules do not apply. An untracked
    `.env.production.local` of the working tree is absent on the base,
    because the extraction holds only the files of the base commit. A
    tracked `.env.production` still reads right on both sides.
  - This comes from a read of the code and of `@next/env` 16.4.6. Nobody ran
    it.
- **Impact if no action:** Serve keeps stale Next.js values after an edit of
  such a file, until a restart. Changes can show a change that the branch
  did not make in each view that shows a value of an untracked
  `.env.production.local`, because only the head reads that file.
- **Root question:** How does Mokly classify each dotenv file that a
  Storybook setup reads, whatever name the mode of its loader selects?
- **Options:**
  - **A.** Add the `production` and `test` dotenv names to the Git inventory
    of the base. Test a modified tracked file and a newly staged file. Cost:
    it fixes only the Git side for two mode names. The branch applied C in
    place of A on 2026-12-01. Effort: Small.
  - **B.** Give the Git inventory and the read hook one candidate-name rule.
    Record the actual loader reads for the freshness check of a kept base.
    This changes the record that the binary sends to the base sidecar, a
    type that Rust and TypeScript share. Effort: Medium.
  - **C.** Make the Git inventory independent of mode names. List each base
    tree path whose file name starts with `.env`, and sample the index with
    one `:(glob)**/.env*` pathspec. Keep the link target names. Cost: a
    staged file such as `.env.example` then also releases a kept base. The
    branch applied C on 2026-12-01. Effort: Small.
  - **D.** Do C, and apply the same prefix rule in the read hook:
    - During the Storybook setup, the hook accepts each file whose name
      starts with `.env`, inside the source root or a dependency directory.
    - Change the Storybook bullet at lines 20-24 and the env candidate
      sentence at lines 125-126 of the inputs page to the prefix rule.
    - Add a Changes case beside the test at
      `tests/sidecar_vite_storybook_changes.test.ts:87`: a Next.js Storybook
      folder under `NODE_ENV=staging`, with an untracked
      `.env.production.local` that only the working tree holds.
    - Add a Serve case beside the test at `tests/vite_env_changes.test.ts:79`
      that edits `.env.production` under `NODE_ENV=staging`.
    - Cost: each `.env*` file that the setup reads becomes an input, also a
      file that no loader of the folder's own Storybook reads. It changes the
      input rule of the page.
    - Effort: Medium.
  - **E.** Copy the mode rule of `@next/env` into the read hook. Under
    `@storybook/nextjs-vite`, the hook also accepts `.env.production` and
    `.env.production.local` when `NODE_ENV` is not `development` or `test`.
    Cost: a Next.js release can change its rule, and the copy then drifts.
    It still changes the input rule, which names only Storybook's loader.
    Effort: Small.
- **Left out:**
  - Force the `development` mode for every loader. It breaks the decision of
    `docs/protocol/mokly-vite-adapter-storybook.md:83-84`: each folder gets
    the values that its own Storybook reads when it runs from its package.
  - State the limit in the docs only. It fails the goal, because Serve and
    Changes still read the wrong values.
  - Ask the binary at each read. The binary rejects each request from the
    sidecar, at `crates/mokly-sidecar/src/wire.rs:90`.
- **Wider fix:** D. One name rule that does not depend on a loader mode then
  holds in the Git inventory and in the read hook, for every loader and
  every `NODE_ENV` value. E fixes only the Next.js loader.
- **Previous examples:**
  - The first case of this class, which the same review found: the Git
    inventory sent the development names only, while the hook accepted
    `.env.production` and `.env.test`. The commit
    `fix(changes): inventory mode dotenv files` fixed it with option C.
  - [vite-base-env-dir-in-checkout.md](./vite-base-env-dir-in-checkout.md):
    the base side skips the precedence rules for an absolute `envDir` inside
    the checkout.
- **Related:**
  - [vite-base-env-dir-in-checkout.md](./vite-base-env-dir-in-checkout.md):
    the same read hook, another cause. Either change can land first.
  - [vite-outside-env-directory.md](./vite-outside-env-directory.md): the
    same check of the source root and the dependency directories, at
    `vite-working-env.ts:93-94`, and the same section "The Base Side". That
    item decides an `envDir` outside the checkout. Neither waits for the
    other.
  - [vite-base-env-link-target-names.md](./vite-base-env-link-target-names.md):
    the same Git inventory in `base_vite_env.rs`. Since option C,
    `target_names` holds only the link target names, and the `.env` prefix
    rule covers the dotenv names. The fix of that item must keep the prefix
    rule.
  - [vite-storybook-setup-file-reads.md](./vite-storybook-setup-file-reads.md):
    the same Storybook bullet of the inputs page and the same read wrapper.
    That item decides which other file reads of a Storybook setup are
    inputs. One edit of the bullet can serve both items.
  - [nextjs-vite-config-root.md](./nextjs-vite-config-root.md): the same
    `refreshNextEnv` function. That item decides from which directory
    Next.js reads its dotenv files. The prefix rule of D holds for every
    directory inside the source root.
- **Recommendation:** D. It covers every `NODE_ENV` value and every loader,
  with the prefix rule that the Git inventory already uses since option C.
  E is smaller, but it copies a rule of another package.
- **Action:** ask the user, because D changes the Storybook env input rule
  of `docs/protocol/mokly-vite-adapter-inputs.md`, and no recorded user
  decision covers that change.
- **Done when:** The read hook and the inputs page agree on the dotenv
  files of a Storybook setup under every `NODE_ENV` value, and the tests of
  D show it. The status line of `docs/protocol/mokly-vite-adapter-inputs.md`
  then no longer names this case.
