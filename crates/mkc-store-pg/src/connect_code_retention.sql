DELETE FROM connect_codes WHERE code_hash IN (
    SELECT code_hash FROM connect_codes
    WHERE expires_at <= $1 ORDER BY expires_at, code_hash LIMIT $2
)
