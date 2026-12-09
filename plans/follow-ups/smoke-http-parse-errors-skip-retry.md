# Smoke HTTP parse errors skip the retry

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from branch `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h`, item 550 of its implementation.
- **Location:** `infra/scripts/smoke.py:53-60` (`HttpClient.request`), `:67-82` (`HttpClient.upgrade`), `:155` (the errors that `check()` records), `:258` (the errors that the retry loop of `main()` catches), `:264` (the outer `except` of `main()`) and `:266-268` (the report write).
- **Reason:** A malformed HTTP answer is rare, the smoke still fails closed meanwhile, and the same gap exists for every smoke request since before the branch that found it.

- **Terms:**
  - **Deployment smoke:** `infra/scripts/smoke.py`, the HTTP checks that run after every rollout of a PR preview, main-preview and production. `docs/protocol/cloud/deployment-smoke-checks.md` states its contract.
  - **`http.client.HTTPException`:** the base class of the Python errors for a malformed HTTP answer. `BadStatusLine`, `IncompleteRead` and `LineTooLong` derive from it and not from `OSError`. `RemoteDisconnected` derives from both.
- **Background:**
  - The smoke retries the complete check at 5-second intervals within its time budget, 60 seconds or 900 seconds on a first install. An attempt fails on `ValueError`, `KeyError`, `TypeError`, `OSError` or `URLError`, at `smoke.py:155` and `:258`.
  - After the last attempt, the smoke writes a JSON report with each check and the final diagnostic, at `:266-268`. The protocol page states: "The runner retries the complete check at five-second intervals within a monotonic time budget", and "After the last attempt it writes a JSON result with revision, UTC time, per-check results and the final diagnostic, then exits 1."
  - `HttpClient.request` sends every urllib request. urllib wraps an `OSError` of the request in `URLError`, but it passes an error of `getresponse()` or of the body read through unchanged.
  - On 2026-12-08, decision 217 D of the Mokly Connect plan added a connect exchange and a link upgrade to the smoke. `HttpClient.upgrade` sends the upgrade through `http.client` directly, because urllib replaces the `Connection` header with `close`. It catches no error either.
  - A smoke failure makes `infra/scripts/rollout.sh` restore the previous Helm release, at `:106-110`. A PR preview deploy fails the same way through `infra/scripts/preview-deploy.sh:77`.
  - Seven requests of `checks()` run before their `check()` call, at `smoke.py:160`, `:171`, `:191`, `:200`, `:210`, `:227` and `:231`. A failure of such a request has no check name in the report, whatever the error type.
- **Problem:** A malformed status line, an over-long header line or a chunked body that ends early raises `BadStatusLine`, `LineTooLong` or `IncompleteRead`. None of them is in the caught lists, so the error leaves `main()` with a traceback. The smoke then makes no second attempt and writes no report. A body with `Content-Length` that ends early raises no error: the read returns the short bytes, and the check then fails with a `ValueError` that the smoke retries.
- **Impact if no action:** A short fault, such as a replica that stops while it answers, fails the rollout and restores the previous release, where a retry five seconds later would have passed. The operator gets a traceback instead of the JSON report.
- **Root question:** How does a malformed HTTP answer become one failed attempt that the smoke retries and reports?
- **Options:**
  - **A.** Change nothing. The smoke still fails closed, and an operator reruns the job. Effort: Small.
  - **B.** Add `http.client.HTTPException` to the caught errors of `check()` at `:155` and of the retry loop at `:258`. The two lists must then stay equal by hand. Effort: Small.
  - **C.** Catch `http.client.HTTPException` in `HttpClient.request` and `HttpClient.upgrade`, and raise it again as an `OSError` with the same message. The retry loop stays as it is. Add two tests through `main()`, with the pattern of `infra/tests/test_smoke_connect.py:58-83`: it patches `smoke.HttpClient`, `time.monotonic` and `time.sleep`, because `main()` creates its own client at `smoke.py:254`. In the first test, one answer has a bad status line and the next is valid, and `main()` returns 0 with `"attempt": 2`. In the second, every answer has a bad status line, and `main()` returns 1 and writes the report with the diagnostic. The double in `infra/tests/smoke_http_support.py` writes every answer through `send_response` at `:138-143`, so a bad status line needs a raw write, and only the upgrade route has a queue of answers, at `:119` and `:213-215`. Effort: Small.
- **Left out:** A retry inside the client. It repeats the exchange request within one attempt, so one run can pass the exchange rate window of 20 attempts in 60 seconds. It also replaces the retry of the complete check that the protocol page states.
- **Wider fix:** C. One error type at one client boundary covers every transport fault, also of a request that a later check adds, and the two caught lists cannot drift apart.
- **Previous examples:** `infra/scripts/smoke-images.py:119-128`: the health wait of the image smoke catches only `URLError`, so `RemoteDisconnected` or `BadStatusLine` ends its loop.
- **Recommendation:** C. It keeps the retry loop and the two caught lists as they are, and it makes a malformed answer one failed attempt, like a reset connection.
- **Action:** fix after merge, apply C, because a Rare product bug of Medium severity waits until after the merge, and the gap predates the branch that found it.
