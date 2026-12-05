CREATE FUNCTION mkc_agent_branch_live_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(NEW.project_id, 'agent-branch', NEW.id, 0);
    RETURN NULL;
END;
$$;

CREATE TRIGGER agent_branches_live_notice_insert
AFTER INSERT ON agent_branches
FOR EACH ROW EXECUTE FUNCTION mkc_agent_branch_live_notice();

CREATE TRIGGER agent_branches_live_notice_update
AFTER UPDATE ON agent_branches
FOR EACH ROW
WHEN (
    ROW(OLD.id, OLD.project_id, OLD.name, OLD.start_branch, OLD.creator_id,
        OLD.creator_name, OLD.created_at)
    IS DISTINCT FROM
    ROW(NEW.id, NEW.project_id, NEW.name, NEW.start_branch, NEW.creator_id,
        NEW.creator_name, NEW.created_at)
)
EXECUTE FUNCTION mkc_agent_branch_live_notice();

CREATE FUNCTION mkc_agent_session_live_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(NEW.project_id, 'agent-session', NEW.id, NEW.last_sequence);
    RETURN NULL;
END;
$$;

CREATE TRIGGER agent_sessions_live_notice_insert
AFTER INSERT ON agent_sessions
FOR EACH ROW EXECUTE FUNCTION mkc_agent_session_live_notice();

CREATE TRIGGER agent_sessions_live_notice_update
AFTER UPDATE ON agent_sessions
FOR EACH ROW
WHEN (
    ROW(OLD.id, OLD.project_id, OLD.agent_branch_id, OLD.agent, OLD.starter_id,
        OLD.starter_name, OLD.created_at, OLD.title)
    IS DISTINCT FROM
    ROW(NEW.id, NEW.project_id, NEW.agent_branch_id, NEW.agent, NEW.starter_id,
        NEW.starter_name, NEW.created_at, NEW.title)
)
EXECUTE FUNCTION mkc_agent_session_live_notice();

CREATE FUNCTION mkc_agent_event_live_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(agent_sessions.project_id, 'agent-event', NEW.session_id, NEW.sequence)
    FROM agent_sessions
    WHERE agent_sessions.id = NEW.session_id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER agent_session_events_live_notice_insert
AFTER INSERT ON agent_session_events
FOR EACH ROW EXECUTE FUNCTION mkc_agent_event_live_notice();
