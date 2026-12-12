//! Postgres queries of the turns' scoped GitHub tokens: the read of a running
//! turn with its kept token, the keep write under a lock of the turn's row,
//! the retire, and the claim, delete and delay writes of the revoke loop.

mod keep;
mod queries;
mod rows;
