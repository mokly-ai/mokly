# Watch a build takeover on the second deploy

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the post-merge follow-up of the deleted plan `plans/build-takeover-on-worker-stop.md`, on the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`.
- **Location:** None.
- **Reason:** The check needs the deployed change: the first deploy after the merge stops old API pods, which cannot hand off yet.

- **Terms:**
  - **Takeover:** when an API pod stops cleanly during the `publish` step of a cloud build, it hands the attempt off, and another API pod continues the same attempt in the same E2B sandbox by reading the publish supervisor's files.
  - **Clean-stop requeue:** a stopping pod puts each attempt before `publish` back in the queue without counting it (Decision 3, Cal's choice of 2026-12-02).
  - **Main preview:** the environment that each push to `main` deploys.
- **Background:** Each push to `main` deploys the cloud and replaces the API pods. The branch makes a running build survive that replacement: a build in `publish` finishes in the same attempt, and a build in `checkout` or `install` restarts without spending one of its five attempts. The first deploy after the merge stops pods that run the old code, which drop their builds as before.
- **Task:** After the merge, start a build of a catalogue whose publish step runs for several minutes on the main preview. Push a second change to `main` while that build is in `publish`, so that the deploy replaces the API pods during the publish step. Read the build in the database or the viewer. Repeat once with the build in `install`.
- **Impact if no action:** A takeover failure in production stays unseen until users report failed or retried builds after deploys.
- **Needs:** The merged change, deployed once, access to the main preview, and a repository with a slow publish step.
- **Done when:** The build that was in `publish` ends in the same attempt number with its whole log, with no repeated output, and the build that was in `install` restarts with its attempt number unchanged.
