//! Serve starts no program that only an empty or relative PATH entry reaches.

use tempfile::TempDir;

use super::cache::Cache;
use super::fixture;
use super::html::close;

#[tokio::test]
async fn serve_does_not_start_a_git_that_only_an_empty_path_entry_reaches() {
    let root = TempDir::new().unwrap();
    let cache = Cache::new();
    let empty = TempDir::new().unwrap();
    let evidence = TempDir::new().unwrap();
    let marker = evidence.path().join("git-started");
    fixture::prepare(root.path());
    fixture::marking_program(root.path(), "git", &marker);
    let child = fixture::command(
        root.path(),
        &cache,
        "plain",
        &["serve", "--no-watch", "--port", "0"],
    )
    .env("PATH", format!(":{}", empty.path().display()))
    .spawn()
    .unwrap();
    let running = super::ready(child, cache, root).await;
    let (_, stderr) = close(running, "-TERM").await;
    assert!(
        !marker.exists(),
        "Serve started the git of its catalogue folder: {stderr}"
    );
}
