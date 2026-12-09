WITH team_items AS (
    SELECT i.seat_kind, i.quantity
    FROM billing_subscription_items i
    JOIN organizations o ON o.id = i.organization_id
    WHERE o.plan = 'team'
)
SELECT
    (SELECT count(*) FROM users WHERE created_at < $1) AS users,
    (SELECT count(*) FROM organizations
     WHERE plan = 'free' AND created_at < $1) AS free_workspaces,
    (SELECT count(*) FROM organizations
     WHERE plan = 'team' AND created_at < $1) AS team_workspaces,
    (SELECT count(*) FROM projects) AS projects,
    (SELECT count(*) FROM publications
     WHERE state = 'ready' AND created_at < $1) AS publications,
    (SELECT coalesce(sum(size), 0)::bigint FROM blobs WHERE stored_at < $1) AS stored_bytes,
    (SELECT count(*) FROM billing_subscriptions s
     JOIN organizations o ON o.id = s.organization_id
     WHERE o.plan = 'team') AS subscriptions,
    (SELECT coalesce(sum(quantity), 0)::bigint FROM team_items
     WHERE seat_kind = 'editor') AS editor_seats,
    (SELECT coalesce(sum(quantity), 0)::bigint FROM team_items
     WHERE seat_kind = 'collaborator') AS collaborator_seats
