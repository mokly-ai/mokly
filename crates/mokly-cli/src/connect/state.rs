//! Persist a machine ID and derive an identity for its checkout.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use mokly_link::wire::exchange::Platform;
use mokly_model::output::validation::hexadecimal;
use rustix::fs::{FlockOperation, flock};
use sha2::{Digest, Sha256};
use tempfile::NamedTempFile;
use thiserror::Error;

const ID_BYTES: usize = 32;

/// Reads and initializes the file that identifies this machine.
pub trait MachineIds {
    /// Return the persisted ID or a failure the command can recover from.
    fn load(&self) -> Result<String, StateError>;
}

/// Machine identifier stored in a user state folder.
pub struct StateFolder {
    /// Location of the state folder, if a suitable home is available.
    pub path: Option<PathBuf>,
}

/// The command could not persist its machine identifier.
#[derive(Debug, Error)]
pub enum StateError {
    /// The state folder is unknown or a file operation failed.
    #[error("[mokly-cli/connect] machine ID state is unavailable")]
    Unavailable,
}

impl MachineIds for StateFolder {
    fn load(&self) -> Result<String, StateError> {
        let folder = self.path.as_deref().ok_or(StateError::Unavailable)?;
        match load(folder) {
            Ok(id) => Ok(id),
            Err(_) => Err(StateError::Unavailable),
        }
    }
}

/// Locate the platform's state folder from the user's environment.
pub fn location(
    platform: Platform,
    state_home: Option<&Path>,
    home: Option<&Path>,
) -> Option<PathBuf> {
    match platform {
        Platform::Linux => state_home
            .filter(|path| path.is_absolute())
            .map(|path| path.join("mokly"))
            .or_else(|| Some(home?.join(".local/state/mokly"))),
        Platform::Macos => Some(home?.join("Library/Application Support/Mokly")),
    }
}

/// Make a run-local ID when the state folder is not available.
pub fn random_id() -> String {
    format!("{:032x}", rand::random::<u128>())
}

/// Hash LF-delimited fields, preserving the work tree path's original bytes.
pub fn checkout_id(machine_id: &str, root: &Path, config_path: &str) -> String {
    let mut hash = Sha256::new();
    for bytes in [
        machine_id.as_bytes(),
        root.as_os_str().as_bytes(),
        config_path.as_bytes(),
    ] {
        hash.update(bytes);
        hash.update(b"\n");
    }
    hash.finalize()[..8]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn load(folder: &Path) -> io::Result<String> {
    fs::create_dir_all(folder)?;
    let path = folder.join("machine-id");
    let file = match File::open(&path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            let temporary = fresh(folder)?;
            if let Err(error) = temporary.persist_noclobber(&path)
                && error.error.kind() != io::ErrorKind::AlreadyExists
            {
                return Err(error.error);
            }
            File::open(&path)?
        }
        Err(error) => return Err(error),
    };
    if let Some(id) = read(&file)? {
        return Ok(id);
    }

    repair(folder, &path, &file)
}

/// Lock the invalid inode and re-read the named file before replacing it.
fn repair(folder: &Path, path: &Path, invalid: &File) -> io::Result<String> {
    flock(invalid, FlockOperation::LockExclusive)?;
    if let Some(id) = read(&File::open(path)?)? {
        return Ok(id);
    }
    if let Err(error) = fresh(folder)?.persist(path) {
        return Err(error.error);
    }
    read(&File::open(path)?)?.ok_or_else(|| io::Error::other("invalid machine ID"))
}

fn fresh(folder: &Path) -> io::Result<NamedTempFile> {
    let mut file = NamedTempFile::new_in(folder)?;
    writeln!(file, "{}", random_id())?;
    Ok(file)
}

fn read(file: &File) -> io::Result<Option<String>> {
    let mut contents = Vec::new();
    file.take((ID_BYTES + 2) as u64)
        .read_to_end(&mut contents)?;
    Ok(str::from_utf8(&contents)
        .ok()
        .and_then(|line| line.strip_suffix('\n'))
        .filter(|id| hexadecimal(id, &[ID_BYTES]))
        .map(str::to_owned))
}
