CREATE INDEX github_pull_requests_head_ref ON github_pull_requests (repository_id, head_ref);

CREATE FUNCTION mkc_agent_branch_github_notice(repository uuid, branch text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_live_notice(agent_branches.project_id, 'agent-branch', agent_branches.id, 0)
    FROM github_project_repositories
    JOIN agent_branches ON agent_branches.project_id = github_project_repositories.project_id
    WHERE github_project_repositories.repository_id = repository
      AND agent_branches.name = branch;
END;
$$;

CREATE FUNCTION mkc_github_branch_agent_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_agent_branch_github_notice(NEW.repository_id, NEW.name);
    RETURN NULL;
END;
$$;

CREATE TRIGGER github_branches_agent_notice_insert
AFTER INSERT ON github_branches
FOR EACH ROW
WHEN (NEW.head_sha IS NOT NULL)
EXECUTE FUNCTION mkc_github_branch_agent_notice();

CREATE TRIGGER github_branches_agent_notice_update
AFTER UPDATE ON github_branches
FOR EACH ROW
WHEN ((OLD.head_sha IS NULL) IS DISTINCT FROM (NEW.head_sha IS NULL))
EXECUTE FUNCTION mkc_github_branch_agent_notice();

CREATE FUNCTION mkc_github_pull_request_agent_notice()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM mkc_agent_branch_github_notice(NEW.repository_id, NEW.head_ref);
    IF TG_OP = 'UPDATE' THEN
        IF OLD.head_ref IS DISTINCT FROM NEW.head_ref THEN
            PERFORM mkc_agent_branch_github_notice(OLD.repository_id, OLD.head_ref);
        END IF;
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER github_pull_requests_agent_notice_insert
AFTER INSERT ON github_pull_requests
FOR EACH ROW EXECUTE FUNCTION mkc_github_pull_request_agent_notice();

CREATE TRIGGER github_pull_requests_agent_notice_update
AFTER UPDATE ON github_pull_requests
FOR EACH ROW
WHEN (
    ROW(OLD.open, OLD.merged, OLD.head_ref, OLD.base_ref, OLD.head_repository_id,
        OLD.base_repository_id)
    IS DISTINCT FROM
    ROW(NEW.open, NEW.merged, NEW.head_ref, NEW.base_ref, NEW.head_repository_id,
        NEW.base_repository_id)
)
EXECUTE FUNCTION mkc_github_pull_request_agent_notice();
