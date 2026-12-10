WITH repository AS (
    SELECT r.id, r.default_branch FROM github_repositories r
    JOIN github_project_repositories p ON p.repository_id = r.id
    WHERE p.project_id = $1
), branches AS (
    SELECT true AS is_default, repository.default_branch AS name,
        (SELECT b.committed_at FROM github_branches b
         WHERE b.repository_id = repository.id AND b.name = repository.default_branch
           AND b.head_sha IS NOT NULL) AS committed_at
    FROM repository
    WHERE repository.default_branch <> ''
    UNION ALL
    SELECT false, b.name, b.committed_at FROM github_branches b
    JOIN repository ON b.repository_id = repository.id
    WHERE b.head_sha IS NOT NULL AND b.name <> repository.default_branch
), found AS (
    SELECT is_default, committed_at, name,
        $2::text IS NOT NULL AND NOT is_default AND name COLLATE "C" = $2 AS exact
    FROM branches
    WHERE $2::text IS NULL OR strpos(lower(name), lower($2)) > 0
)
SELECT is_default, committed_at, name FROM found
WHERE $3::boolean IS NULL
   OR ($3 AND NOT is_default)
   OR (NOT $3 AND NOT is_default AND NOT exact
       AND ($5::text COLLATE "C" = $2
            OR ($4::timestamptz IS NULL AND committed_at IS NULL AND name COLLATE "C" > $5)
            OR ($4 IS NOT NULL
                AND (committed_at IS NULL OR committed_at < $4
                     OR (committed_at = $4 AND name COLLATE "C" > $5)))))
ORDER BY is_default DESC, exact DESC, committed_at DESC NULLS LAST, name COLLATE "C" ASC
LIMIT $6
