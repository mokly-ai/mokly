ALTER TABLE users ADD COLUMN last_active_on date;

CREATE FUNCTION mkc_session_last_active()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE users
    SET last_active_on = (NEW.last_seen_at AT TIME ZONE 'UTC')::date
    WHERE id = NEW.user_id
      AND (last_active_on IS NULL
        OR last_active_on < (NEW.last_seen_at AT TIME ZONE 'UTC')::date);
    RETURN NULL;
END;
$$;

CREATE TRIGGER sessions_last_active
AFTER INSERT OR UPDATE OF last_seen_at ON sessions
FOR EACH ROW EXECUTE FUNCTION mkc_session_last_active();

CREATE TABLE operator_daily_counts (
    day date PRIMARY KEY,
    users bigint NOT NULL CHECK (users >= 0),
    sign_ups bigint NOT NULL CHECK (sign_ups >= 0),
    builds bigint NOT NULL CHECK (builds >= 0),
    active_30_days bigint NOT NULL CHECK (active_30_days >= 0),
    active_90_days bigint NOT NULL CHECK (active_90_days >= 0),
    free_workspaces bigint NOT NULL CHECK (free_workspaces >= 0),
    team_workspaces bigint NOT NULL CHECK (team_workspaces >= 0),
    projects bigint NOT NULL CHECK (projects >= 0),
    publications bigint NOT NULL CHECK (publications >= 0),
    stored_bytes bigint NOT NULL CHECK (stored_bytes >= 0),
    subscriptions bigint NOT NULL CHECK (subscriptions >= 0),
    editor_seats bigint NOT NULL CHECK (editor_seats >= 0),
    collaborator_seats bigint NOT NULL CHECK (collaborator_seats >= 0),
    counted_at timestamptz NOT NULL
);
