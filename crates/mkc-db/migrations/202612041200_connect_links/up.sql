CREATE TABLE connect_replicas (
    id UUID PRIMARY KEY,
    heartbeat_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE connect_codes (
    code_hash TEXT PRIMARY KEY CHECK (code_hash ~ '^[a-f0-9]{64}$'),
    sandbox_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    branch TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    CHECK (expires_at > created_at)
);

CREATE INDEX connect_codes_project_idx ON connect_codes (project_id);

CREATE TABLE connect_links (
    id UUID PRIMARY KEY,
    sandbox_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    branch TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
    link_version INTEGER NOT NULL,
    mokly_version TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('linux', 'macos')),
    machine_label TEXT NOT NULL,
    checkout_id TEXT NOT NULL,
    head_sha TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    replaced_at TIMESTAMPTZ,
    online BOOLEAN NOT NULL DEFAULT false,
    replica_id UUID REFERENCES connect_replicas(id),
    online_changed_at TIMESTAMPTZ NOT NULL,
    serve_state TEXT,
    serve_source TEXT,
    serve_version TEXT,
    serve_retry_seconds INTEGER,
    checkout_branch TEXT,
    goodbye_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    CONSTRAINT connect_links_online_replica CHECK (online = (replica_id IS NOT NULL)),
    CONSTRAINT connect_links_serve_state CHECK (
        CASE
            WHEN serve_state IS NULL OR serve_state = 'starting' THEN
                serve_source IS NULL AND serve_version IS NULL AND serve_retry_seconds IS NULL
            WHEN serve_state = 'ready' THEN
                serve_source IS NOT NULL AND serve_source IN ('checkout', 'bundled')
                AND serve_version IS NOT NULL AND serve_retry_seconds IS NULL
            WHEN serve_state = 'stopped' THEN
                serve_source IS NULL AND serve_version IS NULL
                AND serve_retry_seconds IS NOT NULL AND serve_retry_seconds >= 0
            ELSE false
        END
    )
);

CREATE UNIQUE INDEX connect_links_current_sandbox_idx ON connect_links (sandbox_id)
    WHERE replaced_at IS NULL;
CREATE INDEX connect_links_project_idx ON connect_links (project_id);
CREATE INDEX connect_links_replica_idx ON connect_links (replica_id) WHERE replica_id IS NOT NULL;

CREATE INDEX connect_codes_expiry_idx ON connect_codes (expires_at);
CREATE INDEX connect_links_replaced_idx ON connect_links (replaced_at) WHERE replaced_at IS NOT NULL;
CREATE INDEX connect_links_ended_idx ON connect_links (ended_at) WHERE ended_at IS NOT NULL;
