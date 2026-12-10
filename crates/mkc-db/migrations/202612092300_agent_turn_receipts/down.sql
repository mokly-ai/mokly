DROP TRIGGER agent_branches_live_notice_update ON agent_branches;
ALTER TABLE agent_branches DROP COLUMN commits;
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

DROP TABLE agent_runner_child_threads;
DROP TABLE agent_runner_cursors;
DROP INDEX agent_runner_receipts_position;
ALTER TABLE agent_runner_receipts DROP COLUMN id;
