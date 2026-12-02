WITH allocated AS (
    UPDATE builds SET
        log_sequence = log_sequence + 1,
        publish_stdout_offset = CASE WHEN $4 = 'stdout'
            THEN COALESCE($8, publish_stdout_offset) ELSE publish_stdout_offset END,
        publish_stderr_offset = CASE WHEN $4 = 'stderr'
            THEN COALESCE($8, publish_stderr_offset) ELSE publish_stderr_offset END
    WHERE id = $1 AND attempt_operation_id = $2
        AND ($7::bigint IS NULL OR $7 = CASE $4
            WHEN 'stdout' THEN COALESCE(publish_stdout_offset, 0)
            WHEN 'stderr' THEN COALESCE(publish_stderr_offset, 0)
        END)
    RETURNING id, attempt, log_sequence
)
INSERT INTO build_log_chunks (build_id, sequence, attempt, step, stream, bytes, created_at)
SELECT id, log_sequence, attempt, $3, $4, $5, $6 FROM allocated
