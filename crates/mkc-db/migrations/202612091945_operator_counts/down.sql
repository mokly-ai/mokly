DROP TABLE operator_daily_counts;
DROP TRIGGER sessions_last_active ON sessions;
DROP FUNCTION mkc_session_last_active();
ALTER TABLE users DROP COLUMN last_active_on;
