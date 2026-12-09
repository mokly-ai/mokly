ALTER TABLE connect_links ADD COLUMN notice_sequence BIGINT NOT NULL DEFAULT 0;

CREATE FUNCTION mkc_connect_link_notice_sequence()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.notice_sequence := 0;
    ELSIF ROW(
        OLD.online, OLD.replica_id, OLD.serve_state, OLD.serve_source,
        OLD.serve_version, OLD.serve_retry_seconds, OLD.checkout_branch,
        OLD.goodbye_at, OLD.ended_at, OLD.replaced_at
    ) IS DISTINCT FROM ROW(
        NEW.online, NEW.replica_id, NEW.serve_state, NEW.serve_source,
        NEW.serve_version, NEW.serve_retry_seconds, NEW.checkout_branch,
        NEW.goodbye_at, NEW.ended_at, NEW.replaced_at
    ) THEN
        NEW.notice_sequence := OLD.notice_sequence + 1;
    ELSE
        NEW.notice_sequence := OLD.notice_sequence;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER connect_links_notice_sequence
BEFORE INSERT OR UPDATE ON connect_links
FOR EACH ROW EXECUTE FUNCTION mkc_connect_link_notice_sequence();

CREATE FUNCTION mkc_connect_link_live_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(NEW.project_id, 'connect-link', NEW.id, NEW.notice_sequence);
    RETURN NULL;
END;
$$;

CREATE TRIGGER connect_links_live_notice_insert
AFTER INSERT ON connect_links
FOR EACH ROW EXECUTE FUNCTION mkc_connect_link_live_notice();

CREATE TRIGGER connect_links_live_notice_update
AFTER UPDATE ON connect_links
FOR EACH ROW
WHEN (OLD.notice_sequence IS DISTINCT FROM NEW.notice_sequence)
EXECUTE FUNCTION mkc_connect_link_live_notice();
