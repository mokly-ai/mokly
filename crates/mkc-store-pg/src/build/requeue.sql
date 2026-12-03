UPDATE builds b
SET state = 'queued', attempt = attempt - 1, next_attempt_at = $3,
    step = NULL, attempt_operation_id = NULL, lease_token = NULL, lease_expires_at = NULL,
    deadline_at = NULL, started_at = NULL, finished_at = NULL,
    sandbox_provider_ref = NULL, publish_stdout_offset = NULL, publish_stderr_offset = NULL,
    log_bytes = 0, log_head_sequence = 0, log_elided_bytes = 0, log_complete = false
WHERE b.id = $1 AND b.state = 'running' AND b.lease_token = $2 AND b.lease_expires_at > $3
    AND b.publication_id IS NULL
    AND NOT EXISTS (
        SELECT 1 FROM build_publish_launch_intents i
        WHERE i.build_id = b.id AND i.attempt_operation_id = b.attempt_operation_id
    )
    AND NOT EXISTS (
        SELECT 1 FROM build_upload_grants g
        WHERE g.build_id = b.id AND g.attempt = b.attempt AND g.consumed_at IS NOT NULL
    )
RETURNING b.attempt + 1 AS attempt
