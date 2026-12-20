//! Keep incoming attachments out of Git even when the checkout includes `.context/`.

use std::fs::File;
use std::io::{self, Write};
use std::os::fd::OwnedFd;
use std::path::Path;

use rustix::fs::{AtFlags, Mode, OFlags, linkat, mkdirat, open, openat, statat, unlinkat};
use rustix::io::Errno;

const DIRECTORY: OFlags = OFlags::RDONLY
    .union(OFlags::DIRECTORY)
    .union(OFlags::NOFOLLOW)
    .union(OFlags::CLOEXEC);
const IGNORE: &str = ".gitignore";

/// Prepare the ignore rule for message attachments before the runner starts.
pub trait AttachmentIgnore {
    /// Write the ignore rule in the checkout if the file is absent.
    fn prepare(&self, checkout: &Path) -> io::Result<()>;
}

/// Create the ignore file without replacing an entry or following directory links.
pub struct SystemAttachmentIgnore;

impl AttachmentIgnore for SystemAttachmentIgnore {
    fn prepare(&self, checkout: &Path) -> io::Result<()> {
        let root = open(checkout, DIRECTORY, Mode::empty())?;
        let context = directory(&root, ".context")?;
        let attachments = directory(&context, "attachments")?;
        write_ignore(&attachments)
    }
}

fn directory(parent: &OwnedFd, name: &str) -> io::Result<OwnedFd> {
    match openat(parent, name, DIRECTORY, Mode::empty()) {
        Err(Errno::NOENT) => {
            match mkdirat(parent, name, Mode::RWXU) {
                Ok(()) | Err(Errno::EXIST) => {}
                Err(error) => return Err(error.into()),
            }
            Ok(openat(parent, name, DIRECTORY, Mode::empty())?)
        }
        result => Ok(result?),
    }
}

/// Install a complete rule even if two Connect processes start together.
fn write_ignore(attachments: &OwnedFd) -> io::Result<()> {
    match statat(attachments, IGNORE, AtFlags::SYMLINK_NOFOLLOW) {
        Ok(_) => return Ok(()),
        Err(Errno::NOENT) => {}
        Err(error) => return Err(error.into()),
    }
    let temporary = format!(".gitignore-{:032x}", rand::random::<u128>());
    let mut file = File::from(openat(
        attachments,
        temporary.as_str(),
        OFlags::WRONLY | OFlags::CREATE | OFlags::EXCL | OFlags::CLOEXEC,
        Mode::RUSR | Mode::WUSR,
    )?);
    let installed: io::Result<()> = file.write_all(b"*\n").and_then(|()| {
        match linkat(
            attachments,
            temporary.as_str(),
            attachments,
            IGNORE,
            AtFlags::empty(),
        ) {
            Ok(()) | Err(Errno::EXIST) => Ok(()),
            Err(error) => Err(error.into()),
        }
    });
    let removed = unlinkat(attachments, temporary.as_str(), AtFlags::empty());
    installed?;
    Ok(removed?)
}
