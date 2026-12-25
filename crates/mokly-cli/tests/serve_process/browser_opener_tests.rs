//! Serve starts the browser opener outside its own process group.

use std::ffi::CString;
use std::fs;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::PermissionsExt;
use std::time::Duration;

use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::net::unix::pipe;

use super::cache::Cache;
use super::fixture;
use super::html::{close, write};

#[tokio::test]
async fn serve_open_starts_the_browser_opener_in_its_own_process_group() {
    let root = TempDir::new().unwrap();
    let cache = Cache::new();
    fixture::prepare(root.path());
    let programs = TempDir::new().unwrap();
    write(
        programs.path(),
        "xdg-open",
        "#!/bin/sh\n/bin/ps -o pgid= -p \"$$\" > \"$MOKLY_TEST_BROWSER_GROUP\"\n",
    );
    fs::set_permissions(
        programs.path().join("xdg-open"),
        fs::Permissions::from_mode(0o700),
    )
    .unwrap();
    let group = programs.path().join("browser-group");
    let name = CString::new(group.as_os_str().as_bytes()).unwrap();
    // SAFETY: name is a NUL-terminated path that stays alive until the call returns.
    assert_eq!(unsafe { libc::mkfifo(name.as_ptr(), 0o600) }, 0);
    let mut opened = BufReader::new(
        pipe::OpenOptions::new()
            .read_write(true)
            .open_receiver(&group)
            .unwrap(),
    );
    let child = fixture::command(
        root.path(),
        &cache,
        "plain",
        &["serve", "--no-watch", "--port", "0", "--open"],
    )
    .env("PATH", programs.path())
    .env("MOKLY_TEST_BROWSER_GROUP", &group)
    .spawn()
    .unwrap();
    let running = super::ready(child, cache, root).await;
    let mut browser_group = String::new();
    tokio::time::timeout(
        Duration::from_secs(15),
        opened.read_line(&mut browser_group),
    )
    .await
    .unwrap()
    .unwrap();
    let serve = libc::pid_t::try_from(running.child.id().unwrap()).unwrap();
    // SAFETY: the process ID belongs to this fixture's live child process.
    let serve_group = unsafe { libc::getpgid(serve) };
    assert!(serve_group > 0);
    assert_ne!(
        browser_group.trim().parse::<libc::pid_t>().unwrap(),
        serve_group
    );
    close(running, "-TERM").await;
}
