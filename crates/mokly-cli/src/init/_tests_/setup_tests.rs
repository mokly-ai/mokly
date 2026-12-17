//! A failed whole-file write can be resumed through the setup boundary.

use std::io;
use std::path::Path;

use mokly_cli::grammar::Init;
use unimock::{MockFn, Unimock, matching};

use crate::init::error::{InitError, PathProblem};
use crate::init::files::{Files, FilesMock, Target};
use crate::init::places::{Locate, LocateMock, PackageManager, Places};

use super::{Installer, Setup};

const ROOT: &str = "/repo";
const CONFIG: &str = "/repo/mokly.config.json";
const MANIFEST: &str = "/repo/package.json";
const IGNORE: &str = "/repo/.gitignore";
const SCREEN: &str = "/repo/specs/welcome.screen.html";

#[test]
fn init_retries_a_failed_config_write_and_keeps_the_installed_screen() {
    let options = Init {
        config: None,
        screen: None,
        no_agent_files: true,
    };
    let first = Unimock::new((
        LocateMock::locate
            .some_call(matching!((root, None) if *root == Path::new(ROOT)))
            .returns(Ok(places())),
        FilesMock::read
            .some_call(matching!((path) if *path == Path::new(MANIFEST)))
            .returns(Ok(b"{}".to_vec())),
        FilesMock::check
            .some_call(matching!((_, path) if *path == Path::new(SCREEN)))
            .returns(Ok(target(SCREEN, false))),
        FilesMock::check
            .some_call(matching!((_, path) if *path == Path::new(IGNORE)))
            .returns(Ok(target(IGNORE, false))),
        FilesMock::replace
            .next_call(matching!((_, file, None, _) if file.path == Path::new(SCREEN)))
            .returns(Ok(true)),
        FilesMock::replace
            .next_call(matching!((_, file, None, _) if file.path == Path::new(CONFIG)))
            .returns(Err(InitError::io(
                Path::new(CONFIG),
                io::ErrorKind::PermissionDenied.into(),
            ))),
    ));
    let result = install(&first, &first, &options);
    assert!(
        matches!(result, Err(InitError::PathConflict { path, source: PathProblem::Io(source) })
        if path == Path::new(CONFIG) && source.kind() == io::ErrorKind::PermissionDenied)
    );

    let second = Unimock::new((
        LocateMock::locate
            .some_call(matching!((root, None) if *root == Path::new(ROOT)))
            .returns(Ok(places())),
        FilesMock::read
            .some_call(matching!((path) if *path == Path::new(MANIFEST)))
            .returns(Ok(b"{}".to_vec())),
        FilesMock::check
            .some_call(matching!((_, path) if *path == Path::new(SCREEN)))
            .returns(Ok(target(SCREEN, true))),
        FilesMock::check
            .some_call(matching!((_, path) if *path == Path::new(IGNORE)))
            .returns(Ok(target(IGNORE, false))),
        FilesMock::replace
            .some_call(matching!((_, file, None, _) if file.path == Path::new(CONFIG)))
            .returns(Ok(true)),
        FilesMock::replace
            .some_call(matching!((_, file, None, _) if file.path == Path::new(IGNORE)))
            .returns(Ok(true)),
        FilesMock::replace
            .some_call(matching!((_, file, Some(_), _) if file.path == Path::new(MANIFEST)))
            .returns(Ok(true)),
    ));
    let result = install(&second, &second, &options).unwrap();
    assert_eq!(
        result
            .files
            .iter()
            .map(|file| (file.path.as_str(), file.wrote))
            .collect::<Vec<_>>(),
        [
            ("mokly.config.json", true),
            (".gitignore", true),
            ("package.json", true),
        ]
    );
}

fn install(
    files: &dyn Files,
    locate: &dyn Locate,
    options: &Init,
) -> Result<super::Outcome, InitError> {
    let setup: &dyn Setup = &Installer { files, locate };
    setup.run(Path::new(ROOT), options, Path::new("/packed/SKILL.md"))
}

fn places() -> Places {
    Places {
        root: ROOT.into(),
        directory: ROOT.into(),
        config: target(CONFIG, false),
        package: target(MANIFEST, true),
        manager: PackageManager::Npm,
        schema_package: ROOT.into(),
    }
}

fn target(path: &str, exists: bool) -> Target {
    Target {
        path: path.into(),
        destination: path.into(),
        exists,
    }
}
