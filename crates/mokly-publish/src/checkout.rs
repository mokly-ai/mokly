//! Publication checkout checks through the bounded mokly-git runner.

#[cfg(unix)]
use std::ffi::OsStr;
use std::ffi::OsString;
#[cfg(unix)]
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_git::command::{
    DEFAULT_OUTPUT_LIMIT, DEFAULT_STDERR_LIMIT, ProcessMode, Request, Runner,
};
use mokly_git::error;
use mokly_model::output::repository::Repository;
use mokly_model::output::reservation::is_reservation_name;
use mokly_model::output::upload::Publication;
use mokly_model::output::validation::hexadecimal;

use crate::error::{Error, OutputResult, Result};
use crate::hints::{self, OutputHints};
use crate::identity::ActionsContext;
use crate::runtime::Cancellation;
use crate::status::status_paths;

/// Repository state captured before or after a static build.
#[derive(Clone, Debug)]
pub struct Inspection {
    /// Actual Git repository root, even from a nested working directory.
    pub root: PathBuf,
    /// Full committed checked-out object id.
    pub head_sha: String,
    /// Changed paths except pinned operation-owned paths and authenticated reservations.
    pub changed_paths: Vec<String>,
    /// Output folders used only to suggest literal Git ignore rules.
    pub build_directories: Vec<String>,
}

/// Git boundary used by publication orchestration.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = CheckoutMock))]
pub trait Checkout: Send + Sync {
    /// Check root, committed HEAD, and every porcelain status record.
    fn inspect(
        &self,
        directory: &Path,
        owned: &[PathBuf],
        cancellation: &dyn Cancellation,
    ) -> Result<Inspection>;
    /// Determine repository and branch metadata without replacing the inspected HEAD.
    fn publication(
        &self,
        inspection: &Inspection,
        version: &str,
        repository: Option<&str>,
        actions: &ActionsContext,
        cancellation: &dyn Cancellation,
    ) -> Result<Publication>;
}

/// Git adapter, composed with a dyn Runner at the command boundary.
pub struct GitCheckout {
    /// Git runner with bounded streams and command cancellation.
    pub runner: Arc<dyn Runner>,
    /// Identify build outputs for guidance and authenticate reservation exclusions.
    pub hints: Arc<dyn OutputHints>,
}

impl Checkout for GitCheckout {
    fn inspect(
        &self,
        directory: &Path,
        owned: &[PathBuf],
        cancellation: &dyn Cancellation,
    ) -> Result<Inspection> {
        let root = self.revision(directory, &["rev-parse", "--show-toplevel"], cancellation)?;
        let root = native_path(line_bytes(&root)?)?;
        let head = self.revision(
            &root,
            &["rev-parse", "--verify", "HEAD^{commit}"],
            cancellation,
        )?;
        let head_sha = match str::from_utf8(line_bytes(&head)?) {
            Ok(sha) if hexadecimal(sha, &[40, 64]) => sha.to_owned(),
            _ => return Err(Error::Checkout),
        };
        let (mut paths, mut reservations) = self.status(&root, cancellation)?;
        // A first build can move its private directory into place after Git listed its
        // owner file. Git then says whether the path is a change.
        if paths.iter().any(|path| {
            hints::private_owner(path)
                && !reservations.contains(path)
                && self.hints.absent(&root, path)
        }) {
            (paths, reservations) = self.status(&root, cancellation)?;
        }
        let changed_paths: Vec<_> = paths
            .into_iter()
            .filter(|path| {
                let candidate = root.join(path);
                !owned.iter().any(|owned| candidate.starts_with(owned))
                    && !reservations.iter().any(|directory| {
                        path == directory
                            || path
                                .strip_prefix(directory)
                                .is_some_and(|suffix| suffix.starts_with('/'))
                    })
            })
            .collect();
        let build_directories = if changed_paths.is_empty() {
            Vec::new()
        } else {
            self.hints.directories(&root, &changed_paths)
        };
        Ok(Inspection {
            build_directories,
            root,
            head_sha,
            changed_paths,
        })
    }

    fn publication(
        &self,
        inspection: &Inspection,
        version: &str,
        repository: Option<&str>,
        actions: &ActionsContext,
        cancellation: &dyn Cancellation,
    ) -> Result<Publication> {
        let repository = match repository {
            Some(repository) => Repository::parse(repository).upload()?,
            None => {
                let remotes = self.run(&inspection.root, &["remote"], cancellation)?;
                let remotes = std::str::from_utf8(&remotes)
                    .ok()
                    .ok_or(Error::Repository)?;
                let names: Vec<_> = remotes.lines().filter(|name| !name.is_empty()).collect();
                let name = if names.contains(&"origin") {
                    "origin"
                } else if names.len() == 1 {
                    names[0]
                } else {
                    return Err(Error::Repository);
                };
                let remote = self.run(
                    &inspection.root,
                    &["remote", "get-url", "--", name],
                    cancellation,
                )?;
                let url = line_bytes(&remote).map(str::from_utf8);
                let Ok(Ok(url)) = url else {
                    return Err(Error::Repository);
                };
                Repository::remote(url).upload()?
            }
        };
        let symbolic = match self.run(
            &inspection.root,
            &["symbolic-ref", "--quiet", "--short", "HEAD"],
            cancellation,
        ) {
            Ok(bytes) => line_bytes(&bytes)?.to_vec(),
            Err(Error::Git {
                source:
                    error::Error::CommandFailed {
                        status: Some(1), ..
                    },
            }) => b"HEAD".to_vec(),
            Err(error) => return Err(error),
        };
        let branch = match actions.branch(&symbolic) {
            Ok(branch) => branch,
            Err(source) => return Err(Error::Branch { source }),
        };
        Ok(Publication {
            mokly_version: version.to_owned(),
            repository,
            branch,
            head_sha: inspection.head_sha.clone(),
            pull_request: actions.pull_request(),
        })
    }
}

impl GitCheckout {
    /// The paths that Git lists, and the reservation paths among them that Mokly made.
    fn status(
        &self,
        root: &Path,
        cancellation: &dyn Cancellation,
    ) -> Result<(Vec<String>, Vec<String>)> {
        let status = self.run(
            root,
            &[
                "status",
                "--porcelain=v1",
                "-z",
                "--untracked-files=all",
                "--ignore-submodules=none",
                "--renames",
            ],
            cancellation,
        )?;
        let paths = status_paths(&status)?;
        let named = |path: &String| path.split('/').any(is_reservation_name);
        let reservations = if paths.iter().any(named) {
            self.hints.reservations(root, &paths)
        } else {
            Vec::new()
        };
        Ok((paths, reservations))
    }

    fn revision(
        &self,
        directory: &Path,
        args: &[&str],
        cancellation: &dyn Cancellation,
    ) -> Result<Vec<u8>> {
        match self.run_with_mode(directory, args, cancellation, ProcessMode::PlainGroup) {
            Err(Error::Git { .. }) => Err(Error::Checkout),
            result => result,
        }
    }

    fn run(
        &self,
        directory: &Path,
        args: &[&str],
        cancellation: &dyn Cancellation,
    ) -> Result<Vec<u8>> {
        self.run_with_mode(directory, args, cancellation, ProcessMode::default())
    }

    fn run_with_mode(
        &self,
        directory: &Path,
        args: &[&str],
        cancellation: &dyn Cancellation,
        process_mode: ProcessMode,
    ) -> Result<Vec<u8>> {
        let request = Request {
            process_mode,
            directory: directory.to_owned(),
            args: args.iter().map(OsString::from).collect(),
            output_limit: DEFAULT_OUTPUT_LIMIT,
            stderr_limit: DEFAULT_STDERR_LIMIT,
            stdin: vec![],
        };
        match self.runner.run_cancellable(&request, cancellation) {
            Ok(output) => Ok(output.stdout),
            Err(error::Error::Cancelled) => Err(Error::Cancelled),
            Err(source) => Err(Error::Git { source }),
        }
    }
}

/// The path that Git prints. A Unix path is bytes and can hold other text than UTF-8.
#[cfg(unix)]
fn native_path(bytes: &[u8]) -> Result<PathBuf> {
    Ok(PathBuf::from(OsStr::from_bytes(bytes)))
}

/// The path that Git prints, which Git for Windows writes as UTF-8.
#[cfg(not(unix))]
fn native_path(bytes: &[u8]) -> Result<PathBuf> {
    match str::from_utf8(bytes) {
        Ok(path) => Ok(PathBuf::from(path)),
        Err(_) => Err(Error::Checkout),
    }
}

/// The bytes of a line of Git without its line feed.
fn line_bytes(bytes: &[u8]) -> Result<&[u8]> {
    let value = bytes.strip_suffix(b"\n").unwrap_or(bytes);
    if value.is_empty() {
        return Err(Error::Checkout);
    }
    Ok(value)
}
