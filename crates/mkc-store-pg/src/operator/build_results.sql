SELECT count(*) FILTER (WHERE state = 'published') AS published,
       count(*) FILTER (WHERE state = 'failed') AS failed,
       count(*) FILTER (WHERE state = 'timed-out') AS timed_out,
       count(*) FILTER (WHERE state = 'cancelled') AS cancelled,
       count(*) FILTER (WHERE state = 'superseded') AS superseded
FROM builds
WHERE finished_at >= $1 AND finished_at < $2
