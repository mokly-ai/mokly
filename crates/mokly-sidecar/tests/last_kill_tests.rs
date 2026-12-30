//! Real sidecars whose child process holds none of the shared pipes, so only the last kill of
//! the process tree ends it. A Windows job ends such a child with the binary.

#[cfg(unix)]
mod last_kill;
