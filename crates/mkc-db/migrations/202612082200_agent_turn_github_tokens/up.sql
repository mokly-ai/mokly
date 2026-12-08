ALTER TABLE agent_turns
    ADD COLUMN github_grant_id uuid REFERENCES github_user_tokens(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX agent_turns_token_digest ON agent_turns(token_digest);
CREATE INDEX agent_turns_github_grant ON agent_turns(github_grant_id)
    WHERE github_grant_id IS NOT NULL;

CREATE TABLE agent_turn_github_tokens (
    id uuid PRIMARY KEY,
    turn_id uuid NOT NULL REFERENCES agent_turns(id) ON DELETE CASCADE,
    secret_key_id text,
    secret bytea,
    user_token_digest text NOT NULL CHECK (user_token_digest <> ''),
    expires_at timestamptz,
    created_at timestamptz NOT NULL,
    retired_at timestamptz,
    revoke_attempts integer NOT NULL DEFAULT 0 CHECK (revoke_attempts >= 0),
    revoke_due_at timestamptz,
    closed_at timestamptz,
    close_reason text CHECK (close_reason IN ('revoked', 'gone', 'expired', 'abandoned')),
    CONSTRAINT agent_turn_github_tokens_secret_pair
        CHECK ((secret IS NULL) = (secret_key_id IS NULL)),
    CONSTRAINT agent_turn_github_tokens_secret_open
        CHECK ((secret IS NULL) = (closed_at IS NOT NULL)),
    CONSTRAINT agent_turn_github_tokens_close_pair
        CHECK ((close_reason IS NULL) = (closed_at IS NULL))
);

CREATE INDEX agent_turn_github_tokens_turn ON agent_turn_github_tokens(turn_id);
CREATE UNIQUE INDEX agent_turn_github_tokens_kept ON agent_turn_github_tokens(turn_id)
    WHERE retired_at IS NULL AND closed_at IS NULL;
CREATE INDEX agent_turn_github_tokens_open ON agent_turn_github_tokens(created_at, id)
    WHERE closed_at IS NULL;
