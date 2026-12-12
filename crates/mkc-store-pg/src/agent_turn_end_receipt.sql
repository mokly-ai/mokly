SELECT r.receipt::text AS receipt, t.sandbox_id, b.state = 'ended' AS sandbox_ended
FROM agent_turns t
JOIN agent_branch_sandboxes b ON b.id = t.sandbox_id
JOIN agent_runner_receipts r ON r.runner_id = t.end_runner_id AND r.id = t.end_receipt_id
WHERE t.id = $1 AND t.session_id = $2
