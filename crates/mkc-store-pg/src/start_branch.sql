WITH repository AS (
    SELECT r.id, r.default_branch FROM github_repositories r
    JOIN github_project_repositories p ON p.repository_id = r.id
    WHERE p.project_id = $1
), branches AS (
    SELECT true AS is_default, repository.default_branch AS name,
        (SELECT b.updated_at FROM github_branches b
         WHERE b.repository_id = repository.id AND b.name = repository.default_branch
           AND b.head_sha IS NOT NULL) AS updated_at
    FROM repository
    WHERE repository.default_branch <> ''
    UNION ALL
    SELECT false, b.name, b.updated_at FROM github_branches b
    JOIN repository ON b.repository_id = repository.id
    WHERE b.head_sha IS NOT NULL AND b.name <> repository.default_branch
)
SELECT is_default, updated_at, name FROM branches
WHERE ($2::text IS NULL OR strpos(lower(name), lower($2)) > 0)
  AND ($3::boolean IS NULL
       OR ($3 AND NOT is_default)
       OR (NOT $3 AND NOT is_default
           AND (updated_at < $4 OR (updated_at = $4 AND name COLLATE "C" > $5))))
ORDER BY is_default DESC, updated_at DESC, name COLLATE "C" ASC
LIMIT $6
