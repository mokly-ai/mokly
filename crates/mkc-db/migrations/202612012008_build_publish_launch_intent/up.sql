CREATE TABLE build_publish_launch_intents (
    build_id uuid PRIMARY KEY REFERENCES builds(id) ON DELETE CASCADE,
    attempt_operation_id uuid NOT NULL
);
