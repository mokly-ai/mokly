# Schema generator skips unlisted tables

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/agents-panel-m4-session-records-and-rest-n1pn`, review finding 156.
- **Location:** `diesel.toml`, `scripts/cloud/db-schema.sh`, `crates/mkc-db/src/schema/`.
- **Reason:** The fix changes how every existing schema group is generated, so its output needs its own check, apart from the agent session tables that needed only two registrations.

- **Terms:**
  - **Diesel schema:** the Rust description of each table under `crates/mkc-db/src/schema/`, which Diesel uses to build queries.
  - **Table group:** one filter in `diesel.toml` and one output file that the schema script writes.
- **Background:** `scripts/cloud/db-schema.sh` reads a database that is already migrated, runs `diesel print-schema` once, and splits its output into one file for each table group. Each group lists its tables by hand in `diesel.toml`, and the script holds a second list of the groups and their output files. The agent session branch added five tables and first wrote their schema files by hand, because no group listed them. On 2026-12-08, seven more tables were in no `diesel.toml` group and no `expected_tables` entry of `scripts/cloud/db-schema.sh:15-52`, so the script skips them: `desktop_grants`, `agent_logins`, the usage tables `agent_pool_periods`, `agent_trial_credits`, `agent_usage_entries` and `agent_overage_reports`, and `agent_hidden_tabs`. Five commands of `crates/mkc-db/README.md` print them into five files. The README also prints the five tables of the agent sessions group with a command of its own, although both lists hold them.
- **Problem:** The script silently skips a migrated table that no group lists. Nothing reports the gap, so a new table can get a hand-written schema that the documented command never regenerates. `legacy_build_failures` also has no generated schema today.
- **Impact if no action:** A later migration can leave the Rust schema out of step with Postgres, and the next regeneration rewrites hand-written files unexpectedly.
- **Root question:** How does the documented regeneration write a schema for every migrated table, with no table left out by accident?
- **Options:**
  - **A.** Make the script read its groups and output paths from `diesel.toml`, so one list controls both. A table that no group lists is still skipped. Effort: Medium.
  - **B.** Make the script fail when a migrated table is in no group, with a short list of tables that need no schema. It acts only when someone runs the script, and a new failure needs the user's approval. Effort: Small.
  - **C.** Make the script write every migrated table that no group lists into one generated default file. A new table then gets a schema with no registration. Each table that `crates/mkc-db/README.md` prints with its own command must join a `diesel.toml` group and the script's `expected_tables`, or it appears twice. Effort: Medium.
  - **D.** Add a gate step that regenerates into a temporary copy and fails on a difference or an unlisted table. Each full gate run then needs `diesel_cli`, and a new gate check needs the user's approval. Effort: Medium.
- **Left out:** One schema file with no groups, because the schema has about 2,500 lines and Rust files are capped at 300.
- **Wider fix:** C. A default output removes the skipped case, and it ranks above the detection of B and D.
- **Previous examples:** Commit `56c586ed0` registered the build publish launch intent table by hand in both lists.
- **Related:**
  - `plans/follow-ups/queued-overage-reports-miss-a-replaced-meter.md`: the same file. Its options A and B add a column to `agent_overage_reports`, whose schema the script skips, so that change needs the README command of that table.
  - `plans/follow-ups/late-charge-clips-a-held-calendar-pool.md`, the same kind of change: its option C migrates `agent_usage_entries`, whose schema the generator script skips.
- **Recommendation:** C. It removes the silent skip without a new gate.
- **Action:** fix after merge, apply C, because it changes the generation of every existing group.
