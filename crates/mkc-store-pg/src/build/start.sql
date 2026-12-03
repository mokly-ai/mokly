UPDATE builds b SET state = 'running', attempt = attempt + 1, attempt_operation_id = $3,
    lease_token = $4, lease_expires_at = $5, deadline_at = $6, started_at = $2,
    sandbox_provider_ref = NULL, publish_stdout_offset = 0, publish_stderr_offset = 0,
    step = NULL, log_bytes = 0, log_head_sequence = 0, log_elided_bytes = 0, log_complete = false
WHERE id = $1 AND state = 'queued' AND next_attempt_at <= $2 AND
    (SELECT count(*) FROM builds running JOIN projects rp ON rp.id = running.project_id
     WHERE rp.organization_id = (SELECT organization_id FROM projects WHERE id = b.project_id)
       AND running.state = 'running') < 2
RETURNING b.*
