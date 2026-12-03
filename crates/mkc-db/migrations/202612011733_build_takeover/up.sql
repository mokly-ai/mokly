ALTER TABLE builds
    ADD COLUMN sandbox_provider_ref text,
    ADD COLUMN publish_stdout_offset bigint CHECK (publish_stdout_offset >= 0),
    ADD COLUMN publish_stderr_offset bigint CHECK (publish_stderr_offset >= 0);
