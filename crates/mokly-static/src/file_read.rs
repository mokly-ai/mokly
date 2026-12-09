//! Open regular files for confined reads and hash bounded chunks.

use std::fs::{File, OpenOptions};
use std::io::Read;
#[cfg(unix)]
use std::os::unix::fs::OpenOptionsExt;
#[cfg(windows)]
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Component, Path, PathBuf};

use cap_fs_ext::{DirExt, FollowSymlinks, OpenOptionsFollowExt};
use cap_std::ambient_authority;
use cap_std::fs::{self, Dir};
use mokly_model::fixed;
use sha2::{Digest, Sha256};

use crate::error::{Error, IoResult, Result};

/// Open a regular file for reading without following the final path component.
pub fn open(path: &Path) -> Result<File> {
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    options.custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    #[cfg(windows)]
    options.custom_flags(0x00200000);
    let file = options.open(path).at(fixed!("open regular file"), path)?;
    regular(file, path)
}

/// Open an absolute directory for confined reads without following links.
pub fn open_root(path: &Path) -> Result<Dir> {
    let mut anchor = PathBuf::new();
    let mut names = Vec::new();
    for component in path.components() {
        match component {
            Component::Prefix(_) | Component::RootDir => anchor.push(component.as_os_str()),
            Component::Normal(name) => names.push(name),
            Component::CurDir | Component::ParentDir => {
                return Err(Error::Unexpected { path: path.into() });
            }
        }
    }
    if !anchor.is_absolute() {
        return Err(Error::Unexpected { path: path.into() });
    }
    let mut directory = Dir::open_ambient_dir(anchor, ambient_authority())
        .at(fixed!("open directory anchor"), path)?;
    for name in names {
        directory = directory
            .open_dir_nofollow(name)
            .at(fixed!("open directory"), path)?;
    }
    Ok(directory)
}

/// Open a regular file relative to a held directory without following any link.
pub fn open_confined(root: &Dir, path: &Path) -> Result<File> {
    let mut parents = path.components();
    let Some(Component::Normal(name)) = parents.next_back() else {
        return Err(Error::Unexpected { path: path.into() });
    };
    let mut directory = None;
    for component in parents {
        let Component::Normal(part) = component else {
            return Err(Error::Unexpected { path: path.into() });
        };
        directory = Some(
            directory
                .as_ref()
                .unwrap_or(root)
                .open_dir_nofollow(part)
                .at(fixed!("open directory"), path)?,
        );
    }
    let mut options = fs::OpenOptions::new();
    options.read(true).follow(FollowSymlinks::No);
    #[cfg(unix)]
    fs::OpenOptionsExt::custom_flags(&mut options, libc::O_NONBLOCK);
    let file = directory
        .as_ref()
        .unwrap_or(root)
        .open_with(name, &options)
        .at(fixed!("open regular file"), path)?;
    regular(file.into_std(), path)
}

fn regular(file: File, path: &Path) -> Result<File> {
    let metadata = file.metadata().at(fixed!("inspect open file"), path)?;
    if !metadata.is_file() || metadata.file_type().is_symlink() {
        return Err(Error::Unexpected { path: path.into() });
    }
    Ok(file)
}

pub(crate) fn hash(path: &Path) -> Result<String> {
    let mut file = open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0; 65536];
    loop {
        let read = file.read(&mut buffer).at(fixed!("hash input"), path)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hasher
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}
