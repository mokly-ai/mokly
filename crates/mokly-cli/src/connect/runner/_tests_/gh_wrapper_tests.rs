//! The `gh` wrapper runs the `gh` helper of the given executable with the
//! real `gh`, and its environment file puts it first on `PATH`.

use std::ffi::{OsStr, OsString};
use std::fs::{self, Permissions};
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use tempfile::TempDir;

use super::{GhWrapper, GhWrapperError, SystemGhWrapper, wrapper_folder};

/// Make a folder with a real `gh` that the program lookup accepts.
fn real_gh(root: &Path, name: &str) -> PathBuf {
    let folder = root.join(name);
    fs::create_dir(&folder).unwrap();
    let gh = folder.join("gh");
    fs::write(&gh, "").unwrap();
    fs::set_permissions(&gh, Permissions::from_mode(0o700)).unwrap();
    folder
}

fn run_folder(root: &Path) -> PathBuf {
    let folder = root.join("run");
    fs::create_dir(&folder).unwrap();
    folder
}

fn entries(folder: &Path) -> Vec<PathBuf> {
    fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect()
}

fn mode(path: &Path) -> u32 {
    fs::metadata(path).unwrap().permissions().mode() & 0o777
}

#[test]
fn gh_wrapper_puts_a_wrapper_of_the_real_gh_first_on_path_with_private_modes() {
    let root = TempDir::new().unwrap();
    let root = root.path();
    let tools = real_gh(root, "it's tools");
    let folder = run_folder(root);
    let path = OsString::from(format!(
        "{}/empty:{}:/usr/bin",
        root.display(),
        tools.display()
    ));

    let environment = SystemGhWrapper
        .write(&folder, Path::new("/opt/it's mokly/mokly"), &path)
        .unwrap();

    let bin = wrapper_folder(&folder);
    assert_eq!(
        environment.as_deref().and_then(Path::parent),
        Some(folder.as_path())
    );
    let environment = environment.unwrap();
    assert_eq!(
        fs::read_to_string(&environment).unwrap(),
        format!(
            "PATH=\"{}:{}/empty:{}:/usr/bin\"\n",
            bin.display(),
            root.display(),
            tools.display()
        )
    );
    assert_eq!(
        fs::read_to_string(bin.join("gh")).unwrap(),
        format!(
            "#!/bin/sh\nexec '/opt/it'\\''s mokly/mokly' 'connect' '--runner-helper' 'gh' '{}/it'\\''s tools/gh' \"$@\"\n",
            root.display()
        )
    );
    assert_eq!(
        [&bin, &bin.join("gh"), &environment].map(|path| mode(path)),
        [0o700, 0o700, 0o600]
    );
}

#[test]
fn gh_wrapper_writes_nothing_when_path_holds_no_real_gh() {
    let root = TempDir::new().unwrap();
    let folder = run_folder(root.path());
    let path = OsString::from(format!("{}:/nonexistent", root.path().display()));

    let environment = SystemGhWrapper.write(&folder, Path::new("/opt/mokly"), &path);

    assert_eq!(environment.unwrap(), None);
    assert_eq!(entries(&folder), Vec::<PathBuf>::new());
}

#[test]
fn gh_wrapper_refuses_a_path_or_a_run_folder_that_the_environment_file_cannot_hold() {
    let root = TempDir::new().unwrap();
    let tools = real_gh(root.path(), "tools");
    let folder = run_folder(root.path());
    let with = |tail: &[u8]| {
        let mut path = tools.as_os_str().to_owned();
        path.push(OsStr::from_bytes(tail));
        path
    };
    let usable = tools.as_os_str().to_owned();
    for (case, run, path, expected) in [
        (
            "PATH with a line feed",
            folder.clone(),
            with(b":/a\nb"),
            "PATH",
        ),
        (
            "PATH that is not Unicode",
            folder.clone(),
            with(b":/a\xffb"),
            "PATH",
        ),
        (
            "folder with a colon",
            root.path().join("a:b"),
            usable.clone(),
            "folder",
        ),
        (
            "folder with a line feed",
            root.path().join("a\nb"),
            usable.clone(),
            "folder",
        ),
        (
            "folder that is not Unicode",
            root.path().join(OsStr::from_bytes(b"a\xffb")),
            usable.clone(),
            "folder",
        ),
    ] {
        let result = SystemGhWrapper.write(&run, Path::new("/opt/mokly"), &path);
        let cause = match &result {
            Err(GhWrapperError::Folder) => "folder",
            Err(GhWrapperError::Path) => "PATH",
            _ => "none",
        };
        assert_eq!(cause, expected, "{case}: {result:?}");
    }
    let mut written = entries(root.path());
    written.sort();
    assert_eq!(written, [folder.clone(), tools]);
    assert_eq!(entries(&folder), Vec::<PathBuf>::new());
}
