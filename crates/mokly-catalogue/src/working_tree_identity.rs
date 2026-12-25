//! Obtain a file-object identity from the same confined open used for source streams, and the
//! state of a file from its metadata.

#[cfg(windows)]
use std::fs::File;
#[cfg(windows)]
use std::fs::OpenOptions;
#[cfg(unix)]
use std::fs::{self, File, Metadata};
#[cfg(windows)]
use std::mem::MaybeUninit;
#[cfg(unix)]
use std::os::unix::fs::MetadataExt;
#[cfg(windows)]
use std::os::windows::fs::OpenOptionsExt;
#[cfg(windows)]
use std::os::windows::io::AsRawHandle;
use std::path::Path;

use mokly_source_interface::error::{Result, SourceError};
use mokly_source_interface::read_states::{FileState, FileStates};
#[cfg(windows)]
use windows_sys::Win32::Storage::FileSystem::{
    BY_HANDLE_FILE_INFORMATION, FILE_ATTRIBUTE_DIRECTORY, FILE_FLAG_BACKUP_SEMANTICS,
    FILE_READ_ATTRIBUTES, GetFileInformationByHandle,
};

use crate::working_tree::WorkingTree;
use crate::working_tree_stream;

const OPERATION: &str = "read file identity";

/// The Unix epoch in the 100-nanosecond intervals of a Windows file time.
#[cfg(windows)]
const UNIX_EPOCH_INTERVALS: i128 = 116_444_736_000_000_000;

impl FileStates for WorkingTree {
    fn state(&self, path: &Path) -> Result<Option<FileState>> {
        match native_state(path) {
            Err(error) if error.is_vanished() => Ok(None),
            result => result,
        }
    }
}

pub(crate) fn read(path: &Path) -> Result<Option<String>> {
    let Some((file, _)) = working_tree_stream::confined(path, OPERATION)? else {
        return Ok(None);
    };
    object(&file, path).map(Some)
}

#[cfg(unix)]
fn native_state(path: &Path) -> Result<Option<FileState>> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(source) => return Err(failure(path, source)),
    };
    if !metadata.is_file() {
        return Ok(None);
    }
    let modified = i128::from(metadata.mtime()) * 1_000_000_000 + i128::from(metadata.mtime_nsec());
    let state = FileState::new(&object_of(&metadata), metadata.len(), modified);
    Ok(Some(state))
}

#[cfg(unix)]
fn object(file: &File, path: &Path) -> Result<String> {
    match file.metadata() {
        Ok(metadata) => Ok(object_of(&metadata)),
        Err(source) => Err(failure(path, source)),
    }
}

#[cfg(unix)]
fn object_of(metadata: &Metadata) -> String {
    format!("{}:{}", metadata.dev(), metadata.ino())
}

#[cfg(windows)]
fn native_state(path: &Path) -> Result<Option<FileState>> {
    let opened = OpenOptions::new()
        .access_mode(FILE_READ_ATTRIBUTES)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS)
        .open(path);
    let file = match opened {
        Ok(file) => file,
        Err(source) => return Err(failure(path, source)),
    };
    let information = information(&file, path)?;
    if information.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY != 0 {
        return Ok(None);
    }
    let written = information.ftLastWriteTime;
    let intervals = wide(written.dwHighDateTime, written.dwLowDateTime);
    let modified = (i128::from(intervals) - UNIX_EPOCH_INTERVALS) * 100;
    let length = wide(information.nFileSizeHigh, information.nFileSizeLow);
    let state = FileState::new(&object_of(&information), length, modified);
    Ok(Some(state))
}

#[cfg(windows)]
fn object(file: &File, path: &Path) -> Result<String> {
    Ok(object_of(&information(file, path)?))
}

#[cfg(windows)]
fn object_of(information: &BY_HANDLE_FILE_INFORMATION) -> String {
    let index = wide(information.nFileIndexHigh, information.nFileIndexLow);
    format!("{}:{index}", information.dwVolumeSerialNumber)
}

#[cfg(windows)]
fn wide(high: u32, low: u32) -> u64 {
    (u64::from(high) << 32) | u64::from(low)
}

#[cfg(windows)]
fn information(file: &File, path: &Path) -> Result<BY_HANDLE_FILE_INFORMATION> {
    let mut information = MaybeUninit::<BY_HANDLE_FILE_INFORMATION>::uninit();
    // SAFETY: The owned file stays open throughout the call. The output has the exact API type and sufficient storage.
    if unsafe { GetFileInformationByHandle(file.as_raw_handle(), information.as_mut_ptr()) } == 0 {
        return Err(failure(path, std::io::Error::last_os_error()));
    }
    // SAFETY: A successful call initializes the complete output structure.
    Ok(unsafe { information.assume_init() })
}

fn failure(path: &Path, source: std::io::Error) -> SourceError {
    SourceError::Io {
        operation: OPERATION,
        path: path.into(),
        source,
    }
}
