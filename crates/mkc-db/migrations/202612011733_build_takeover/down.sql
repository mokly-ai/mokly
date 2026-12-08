ALTER TABLE builds
    DROP COLUMN publish_stderr_offset,
    DROP COLUMN publish_stdout_offset,
    DROP COLUMN sandbox_provider_ref;
