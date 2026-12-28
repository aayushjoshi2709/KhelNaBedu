-- Who comes back to whom: the number the app is built to raise
-- (docs/ENGAGEMENT.md). A pair is two people who finished a game at the same
-- table. One row for each week in which pairs first played together, for those
-- who were friends at their first game and those who were not.
--
--   pairs               first played together in that week
--   rematched_that_day  played more than one game on that first day
--   back_within_a_week  played again on a later day, within 7 days
--
-- A week appears once all its pairs have had 7 full days to come back, and
-- leaves after 13 weeks. Days are Indian time and turn over at 4 a.m., so one
-- night's play is one day.
--
-- Run it on a database: psql "$DATABASE_URL" -f deploy/pairs.sql
WITH now_in_india AS (
	SELECT (now() AT TIME ZONE 'Asia/Kolkata' - interval '4 hours')::date AS today
),
first_day AS (
	SELECT a, b, day, games, friends, date_trunc('week', day)::date AS week_of
	FROM pair_days
	WHERE first_time
)
SELECT f.week_of,
	CASE WHEN f.friends THEN 'friends' ELSE 'not yet friends' END AS met_as,
	count(*) AS pairs,
	count(*) FILTER (WHERE f.games > 1) AS rematched_that_day,
	count(*) FILTER (WHERE again.yes) AS back_within_a_week,
	round(100.0 * count(*) FILTER (WHERE again.yes) / count(*), 1) AS percent
FROM first_day f
CROSS JOIN now_in_india n
CROSS JOIN LATERAL (
	SELECT EXISTS (SELECT 1 FROM pair_days p
		WHERE p.a = f.a AND p.b = f.b AND p.day > f.day AND p.day <= f.day + 7) AS yes
) again
-- The week's last first day is week_of + 6, and its 7 days end at week_of + 13.
WHERE f.week_of + 13 < n.today AND f.week_of >= n.today - 91
GROUP BY f.week_of, f.friends
ORDER BY f.week_of, f.friends;
