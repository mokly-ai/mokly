//! Per-receiver credentials and atomic file updates.

use std::collections::BTreeMap;
use std::env;
use std::fs::{self, File, OpenOptions, TryLockError};
use std::io::{self, BufReader};
#[cfg(unix)]
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use async_trait::async_trait;

use crate::{Error, Login, Receiver, Result, Secrets};

type Entries = BTreeMap<String, Option<Login>>;

/// Reads and serialized updates of the local login store.
#[async_trait]
pub trait CredentialStore: Send + Sync {
    /// Read a login without writing to the store or contacting the receiver.
    fn read(&self, receiver: &Receiver, secrets: &mut Secrets) -> Result<Option<Login>>;

    /// Begin an exclusive update, including the network use of a rotating token.
    async fn lock(&self) -> Result<Box<dyn CredentialUpdate + '_>>;

    /// Begin an exclusive update if the store is free. Return `None` if it is busy.
    async fn try_lock(&self) -> Result<Option<Box<dyn CredentialUpdate + '_>>>;
}

/// Mutations while the caller holds exclusive access to the credential store.
pub trait CredentialUpdate: Send {
    /// Save the new credential pair for this receiver.
    fn save(&self, receiver: &Receiver, login: Login, secrets: &mut Secrets) -> Result<()>;

    /// Remove this receiver's login.
    fn remove(&self, receiver: &Receiver, secrets: &mut Secrets) -> Result<()>;
}

/// The operating system's credential store and its per-user file fallback.
pub struct Store {
    directory: PathBuf,
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    native: bool,
}

impl Store {
    /// Use the current user's system store and configuration directory.
    pub fn system() -> Result<Self> {
        let directory = configuration_directory().ok_or(Error::ConfigurationDirectory)?;
        Ok(Self {
            directory: directory.join("mokly"),
            #[cfg(any(target_os = "macos", target_os = "windows"))]
            native: true,
        })
    }

    /// Use a specific directory for a file-only store.
    pub fn in_directory(directory: PathBuf) -> Self {
        Self {
            directory,
            #[cfg(any(target_os = "macos", target_os = "windows"))]
            native: false,
        }
    }

    fn path(&self) -> PathBuf {
        self.directory.join("credentials.json")
    }

    fn locked(&self, file: File) -> Box<dyn CredentialUpdate + '_> {
        Box::new(LockedStore {
            store: self,
            _lock: file,
        })
    }

    fn read_file(&self, secrets: &mut Secrets) -> Result<Entries> {
        let file = match File::open(self.path()) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Entries::new()),
            Err(_) => return Err(Error::Store),
        };
        let Ok(entries) = serde_json::from_reader::<_, Entries>(BufReader::new(file)) else {
            return Err(Error::Store);
        };
        for login in entries.values().flatten() {
            secrets.read(login);
        }
        Ok(entries)
    }

    fn replace_file(&self, entries: &Entries) -> Result<()> {
        let mut builder = tempfile::Builder::new();
        #[cfg(unix)]
        builder.permissions(fs::Permissions::from_mode(0o600));
        builder.prefix(".credentials-");
        let Ok(mut temporary) = builder.tempfile_in(&self.directory) else {
            return Err(Error::Store);
        };
        if serde_json::to_writer(temporary.as_file_mut(), entries).is_err()
            || temporary.as_file().sync_all().is_err()
            || temporary.persist(self.path()).is_err()
        {
            return Err(Error::Store);
        }
        Ok(())
    }
}

#[async_trait]
impl CredentialStore for Store {
    fn read(&self, receiver: &Receiver, secrets: &mut Secrets) -> Result<Option<Login>> {
        let fallback = self.read_file(secrets)?.remove(receiver.origin());
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        if fallback.is_none() && self.native {
            return crate::system_store::read(receiver, secrets);
        }
        Ok(fallback.flatten())
    }

    async fn lock(&self) -> Result<Box<dyn CredentialUpdate + '_>> {
        let directory = self.directory.clone();
        let Ok(file) = tokio::task::spawn_blocking(move || {
            let file = open_lock_file(&directory)?;
            match file.lock() {
                Ok(()) => Ok(file),
                Err(_) => Err(Error::Store),
            }
        })
        .await
        else {
            return Err(Error::Store);
        };
        Ok(self.locked(file?))
    }

    async fn try_lock(&self) -> Result<Option<Box<dyn CredentialUpdate + '_>>> {
        let directory = self.directory.clone();
        let Ok(file) = tokio::task::spawn_blocking(move || {
            let file = open_lock_file(&directory)?;
            match file.try_lock() {
                Ok(()) => Ok(Some(file)),
                Err(TryLockError::WouldBlock) => Ok(None),
                Err(TryLockError::Error(_)) => Err(Error::Store),
            }
        })
        .await
        else {
            return Err(Error::Store);
        };
        Ok(file?.map(|file| self.locked(file)))
    }
}

fn open_lock_file(path: &Path) -> Result<File> {
    let mut directory = fs::DirBuilder::new();
    directory.recursive(true);
    #[cfg(unix)]
    directory.mode(0o700);
    if directory.create(path).is_err() {
        return Err(Error::Store);
    }
    let mut options = OpenOptions::new();
    options.read(true).write(true).create(true).truncate(false);
    #[cfg(unix)]
    options.mode(0o600);
    let Ok(file) = options.open(path.join("credentials.lock")) else {
        return Err(Error::Store);
    };
    Ok(file)
}

struct LockedStore<'a> {
    store: &'a Store,
    _lock: File,
}

impl CredentialUpdate for LockedStore<'_> {
    fn save(&self, receiver: &Receiver, login: Login, secrets: &mut Secrets) -> Result<()> {
        let mut entries = self.store.read_file(secrets)?;
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        if self.store.native && crate::system_store::save(receiver, &login).is_ok() {
            if entries.remove(receiver.origin()).is_some() {
                self.store.replace_file(&entries)?;
            }
            return Ok(());
        }
        entries.insert(receiver.origin().to_owned(), Some(login));
        self.store.replace_file(&entries)
    }

    fn remove(&self, receiver: &Receiver, secrets: &mut Secrets) -> Result<()> {
        let mut entries = self.store.read_file(secrets)?;
        let removed = entries.remove(receiver.origin());
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        if self.store.native
            && let Err(error) = crate::system_store::remove(receiver)
        {
            if removed.is_none() {
                return Err(error);
            }
            // Keep a revoked fallback from exposing a stale native entry.
            entries.insert(receiver.origin().to_owned(), None);
        }
        if removed.is_some() {
            self.store.replace_file(&entries)?;
        }
        Ok(())
    }
}

fn configuration_directory() -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    return env::home_dir().map(|home| home.join("Library/Application Support"));
    #[cfg(windows)]
    return absolute_env("APPDATA")
        .or_else(|| env::home_dir().map(|home| home.join("AppData/Roaming")));
    #[cfg(not(any(target_os = "macos", windows)))]
    return absolute_env("XDG_CONFIG_HOME")
        .or_else(|| env::home_dir().map(|home| home.join(".config")));
}

#[cfg(not(target_os = "macos"))]
fn absolute_env(name: &str) -> Option<PathBuf> {
    env::var_os(name)
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
}
