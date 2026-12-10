CREATE TABLE screen_grants (
    digest text PRIMARY KEY CHECK (digest ~ '^[0-9a-f]{64}$'),
    agent_branch_id uuid NOT NULL REFERENCES agent_branches(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX screen_grants_expiry ON screen_grants(expires_at);

CREATE FUNCTION consume_screen_grant(grant_digest text, grant_branch_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    reader uuid;
BEGIN
    DELETE FROM public.screen_grants AS stored
    WHERE stored.digest = grant_digest AND stored.agent_branch_id = grant_branch_id
    RETURNING CASE WHEN stored.expires_at > clock_timestamp() THEN stored.user_id END
    INTO reader;
    RETURN reader;
END;
$$;
