ALTER TABLE agent_turns
    ADD COLUMN github_grant_id uuid REFERENCES github_user_tokens(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX agent_turns_token_digest ON agent_turns(token_digest);
CREATE INDEX agent_turns_github_grant ON agent_turns(github_grant_id)
    WHERE github_grant_id IS NOT NULL;

CREATE TABLE agent_turn_github_tokens (
    id uuid PRIMARY KEY,
    turn_id uuid NOT NULL,
    secret_key_id text NOT NULL,
    secret bytea NOT NULL,
    user_token_digest text NOT NULL CHECK (user_token_digest <> ''),
    expires_at timestamptz,
    created_at timestamptz NOT NULL,
    retired_at timestamptz,
    revoke_attempts integer NOT NULL DEFAULT 0 CHECK (revoke_attempts >= 0),
    revoke_due_at timestamptz
);

CREATE UNIQUE INDEX agent_turn_github_tokens_kept ON agent_turn_github_tokens(turn_id)
    WHERE retired_at IS NULL;
CREATE INDEX agent_turn_github_tokens_claim ON agent_turn_github_tokens(created_at, id);
