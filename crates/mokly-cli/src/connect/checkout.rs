//! Read a local Git work tree and, for Connect, its exchange identity.

use std::ffi::{OsStr, OsString};
use std::fs;
use std::io;
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_git::command::{
    DEFAULT_OUTPUT_LIMIT, DEFAULT_STDERR_LIMIT, ProcessMode, Request, Runner,
};
use mokly_git::error::Error as GitError;
use mokly_link::wire::Branch;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::output::repository::Repository;
use mokly_model::output::validation::{hexadecimal, portable_path};
use thiserror::Error;

/// Current symbolic branch, including names that cannot be sent on the link.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum BranchValue {
    /// The checkout has no symbolic branch.
    Detached,
    /// The branch fits the wire grammar.
    Named(Branch),
    /// The Git name breaks the wire grammar. Keep its bytes to detect changes.
    Invalid(Vec<u8>),
}

impl BranchValue {
    /// The value to send in the exchange and on the status channel.
    pub fn wire(&self) -> Option<Branch> {
        match self {
            Self::Named(branch) => Some(branch.clone()),
            Self::Detached | Self::Invalid(_) => None,
        }
    }
}

/// The work tree, configuration and branch shared by both serve hosts.
#[derive(Clone, Debug)]
pub struct LocalCheckout {
    /// Physical Git work tree root.
    pub root: PathBuf,
    /// Physical configuration file.
    pub config: PathBuf,
    /// Branch to report when the command starts.
    pub branch: BranchValue,
    /// HEAD file in this Git work tree's Git directory.
    pub head_file: PathBuf,
    /// Bytes sampled before the first symbolic branch read.
    pub head_contents: Option<Vec<u8>>,
}

/// A checkout and the additional identity that Connect exchanges.
#[derive(Clone, Debug)]
pub struct Checkout {
    /// Work tree that Connect serves.
    pub local: LocalCheckout,
    /// Configuration path relative to the work tree root.
    pub config_path: String,
    /// Normalized remote identity, without credentials.
    pub repository: Repository,
    /// The commit of HEAD.
    pub head_sha: String,
}

/// Why the command cannot describe a checkout to the host.
#[derive(Debug, Error, Eq, PartialEq)]
pub enum CheckoutError {
    /// Git could not determine a work tree root.
    #[error("[mokly-cli/connect] outside a Git work tree")]
    WorkTree,
    /// Git could not find a commit at HEAD.
    #[error("[mokly-cli/connect] checkout has no commit")]
    Commit,
    /// No usable remote identity could be determined.
    #[error("[mokly-cli/connect] repository identity could not be read")]
    Repository,
    /// The configuration path cannot be sent to the host.
    #[error("[mokly-cli/connect] configuration path is outside the work tree or invalid")]
    ConfigPath,
    /// Git could not determine the absolute Git directory.
    #[error("[mokly-cli/connect] Git directory could not be read")]
    GitDirectory,
    /// Git could not determine whether HEAD is symbolic or detached.
    #[error("[mokly-cli/connect] Git branch could not be read")]
    Branch,
}

impl CheckoutError {
    /// Terminal detail that carries no Git output or remote credentials.
    pub fn detail(&self) -> Fixed {
        match self {
            Self::WorkTree => {
                fixed!(
                    "Connect requires a Git checkout. The configuration is outside a Git work tree."
                )
            }
            Self::Commit => fixed!("Connect requires a Git checkout with a commit."),
            Self::Repository => {
                fixed!(
                    "Connect requires a repository identity from the origin remote or the only remote."
                )
            }
            Self::ConfigPath => {
                fixed!("Connect requires a valid configuration path inside the Git work tree.")
            }
            Self::GitDirectory => fixed!("Connect could not read the Git directory."),
            Self::Branch => fixed!("Connect could not read the Git branch."),
        }
    }
}

/// Read checkout identity and detect changes without using CI variables.
#[cfg_attr(test, unimock::unimock(api = CheckoutReaderMock))]
pub trait CheckoutReader: Send + Sync {
    /// Read the initial checkout and validate its exchange fields.
    fn read(&self, config: &Path) -> Result<Checkout, CheckoutError>;
    /// Read the bytes that identify the current HEAD.
    fn head(&self, head_file: &Path) -> io::Result<Vec<u8>>;
    /// Read the current symbolic branch or detached state.
    fn branch(&self, directory: &Path) -> Result<BranchValue, CheckoutError>;
}

/// Git checkout reader using the bounded Mokly Git runner.
pub struct GitCheckout {
    /// Runner for read-only Git commands.
    pub runner: Arc<dyn Runner>,
}

impl CheckoutReader for GitCheckout {
    fn read(&self, config: &Path) -> Result<Checkout, CheckoutError> {
        let (root, config, head_sha) = self.work_tree(config)?;
        let repository = self.repository(config.parent().ok_or(CheckoutError::ConfigPath)?)?;
        let config_path = config
            .strip_prefix(&root)
            .ok()
            .and_then(Path::to_str)
            .filter(|path| portable_path(path).is_ok())
            .ok_or(CheckoutError::ConfigPath)?
            .to_owned();
        Ok(Checkout {
            local: self.read_branch(root, config)?,
            config_path,
            repository,
            head_sha,
        })
    }

    fn head(&self, head_file: &Path) -> io::Result<Vec<u8>> {
        fs::read(head_file)
    }

    fn branch(&self, directory: &Path) -> Result<BranchValue, CheckoutError> {
        match self.run(directory, &["symbolic-ref", "--quiet", "--short", "HEAD"]) {
            Ok(bytes) => {
                if let Some(branch) = text_line(&bytes).and_then(|line| Branch::new(line).ok()) {
                    Ok(BranchValue::Named(branch))
                } else {
                    Ok(BranchValue::Invalid(without_lf(&bytes).to_vec()))
                }
            }
            Err(GitError::CommandFailed {
                status: Some(1), ..
            }) => Ok(BranchValue::Detached),
            Err(_) => Err(CheckoutError::Branch),
        }
    }
}

impl GitCheckout {
    /// Read the work tree and branch without looking up an exchange identity.
    pub(crate) fn read_local(&self, config: &Path) -> Result<LocalCheckout, CheckoutError> {
        let (root, config, _) = self.work_tree(config)?;
        if !config.starts_with(&root) {
            return Err(CheckoutError::WorkTree);
        }
        self.read_branch(root, config)
    }

    fn work_tree(&self, config: &Path) -> Result<(PathBuf, PathBuf, String), CheckoutError> {
        let Ok(config) = config.canonicalize() else {
            return Err(CheckoutError::ConfigPath);
        };
        let directory = config.parent().ok_or(CheckoutError::ConfigPath)?;
        let root = match self.run(directory, &["rev-parse", "--show-toplevel"]) {
            Ok(bytes) => raw_path(&bytes),
            Err(_) => return Err(CheckoutError::WorkTree),
        };
        let Ok(root) = root.canonicalize() else {
            return Err(CheckoutError::WorkTree);
        };
        let Ok(head_sha) = self.run(directory, &["rev-parse", "--verify", "HEAD^{commit}"]) else {
            return Err(CheckoutError::Commit);
        };
        let head_sha = text_line(&head_sha)
            .filter(|line| hexadecimal(line, &[40, 64]))
            .ok_or(CheckoutError::Commit)?
            .to_owned();
        Ok((root, config, head_sha))
    }

    fn read_branch(&self, root: PathBuf, config: PathBuf) -> Result<LocalCheckout, CheckoutError> {
        let directory = config.parent().ok_or(CheckoutError::ConfigPath)?;
        let Ok(git_dir) = self.run(directory, &["rev-parse", "--absolute-git-dir"]) else {
            return Err(CheckoutError::GitDirectory);
        };
        let git_dir = raw_path(&git_dir);
        if !git_dir.is_absolute() {
            return Err(CheckoutError::GitDirectory);
        }
        let head_file = git_dir.join("HEAD");
        let head_contents = self.head(&head_file).ok();
        let branch = self.branch(directory)?;
        Ok(LocalCheckout {
            root,
            config,
            branch,
            head_file,
            head_contents,
        })
    }

    fn repository(&self, directory: &Path) -> Result<Repository, CheckoutError> {
        let Ok(remotes) = self.run(directory, &["remote"]) else {
            return Err(CheckoutError::Repository);
        };
        let remotes = text_line(&remotes).ok_or(CheckoutError::Repository)?;
        let names: Vec<_> = remotes.lines().filter(|name| !name.is_empty()).collect();
        let name = if names.contains(&"origin") {
            "origin"
        } else if let [name] = names.as_slice() {
            name
        } else {
            return Err(CheckoutError::Repository);
        };
        let Ok(remote) = self.run(directory, &["remote", "get-url", "--", name]) else {
            return Err(CheckoutError::Repository);
        };
        text_line(&remote)
            .and_then(|remote| Repository::remote(remote).ok())
            .ok_or(CheckoutError::Repository)
    }

    fn run(&self, directory: &Path, args: &[&str]) -> Result<Vec<u8>, GitError> {
        let output = self.runner.run(&Request {
            process_mode: ProcessMode::PlainGroup,
            directory: directory.to_owned(),
            args: args.iter().map(OsString::from).collect(),
            stdin: Vec::new(),
            output_limit: DEFAULT_OUTPUT_LIMIT,
            stderr_limit: DEFAULT_STDERR_LIMIT,
        })?;
        Ok(output.stdout)
    }
}

fn without_lf(bytes: &[u8]) -> &[u8] {
    bytes.strip_suffix(b"\n").unwrap_or(bytes)
}

fn text_line(bytes: &[u8]) -> Option<&str> {
    str::from_utf8(without_lf(bytes)).ok()
}

fn raw_path(bytes: &[u8]) -> PathBuf {
    PathBuf::from(OsStr::from_bytes(without_lf(bytes)))
}
