//! The fakes of the Bun install tests: one shared set of boundaries, so the
//! order of the calls holds across them, and a private copy whose paths are
//! absolute on every platform. The call macros need `unimock::MockFn` in
//! scope.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use mokly_git::identity::RepoPath;
use mokly_sidecar::methods::ModuleResolution;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::cache_types::{Builder, StorageMock};
use crate::commands::Command;
use crate::comparison_steps::{Step, StepsMock};
use crate::dependencies::DependencyTiers;
use crate::dependency_types::Request;
use crate::error::{Error, InternalError, Result};
use crate::inputs::Inputs;
use crate::install::Install;
use crate::manager::{Manager, Root};
use crate::manager_command;

/// A folder of the private copy of these tests, absolute on every platform.
pub(crate) fn at(relative: &str) -> PathBuf {
    let copy = Path::new(if cfg!(windows) {
        r"C:\install"
    } else {
        "/install"
    });
    if relative.is_empty() {
        copy.to_owned()
    } else {
        copy.join(relative)
    }
}

fn bun(directory: &str) -> Root {
    Root {
        directory: directory.into(),
        manager: Manager::Bun,
        requested: None,
        version: "1.2.0".into(),
        classic: None,
        berry_cache: None,
    }
}

/// One output line of `bun pm bin` that names `path`.
pub(crate) fn line(path: PathBuf) -> Vec<u8> {
    let mut output = path.into_os_string().into_encoded_bytes();
    output.push(b'\n');
    output
}

/// The `bun pm bin` output that names the folder `relative` as the root.
pub(crate) fn bin(relative: &str) -> Vec<u8> {
    line(at(relative).join("node_modules/.bin"))
}

/// Whether `command` asks Bun for its root in the folder `relative`.
pub(crate) fn selecting(command: &Command, relative: &str) -> bool {
    command.program == "bun"
        && command.directory == at(relative)
        && command.args == ["pm", "bin", "--no-env-file"]
}

/// Whether `command` is the locked Bun install in the folder `relative`.
pub(crate) fn installing(command: &Command, relative: &str) -> bool {
    command.program == "bun"
        && command.directory == at(relative)
        && command.cache.is_none()
        && command.args == manager_command::arguments(&bun(relative), &at(""), false)
}

/// A file system failure of a move.
pub(crate) fn denied() -> Error {
    InternalError::Io {
        source: io::Error::from(io::ErrorKind::PermissionDenied),
    }
    .into()
}

/// The listing of a folder of the copy.
macro_rules! listing {
    ($folder:literal, [$($name:literal),*]) => {
        $crate::cache_types::StorageMock::names
            .next_call(::unimock::matching!(
                (path) if *path == $crate::install::bun_install_fixture::at($folder)
            ))
            .returns(Ok(vec![$(::std::ffi::OsString::from($name)),*]))
    };
}
pub(crate) use listing;

/// A move from one path of the copy to another.
macro_rules! moving {
    ($from:literal, $to:literal, $result:expr) => {
        $crate::cache_types::StorageMock::rename
            .next_call(::unimock::matching!(
                (from, to) if *from == $crate::install::bun_install_fixture::at($from)
                    && *to == $crate::install::bun_install_fixture::at($to)
            ))
            .returns($result)
    };
}
pub(crate) use moving;

/// `bun pm bin` in a folder of the copy.
macro_rules! select {
    ($folder:literal, $result:expr) => {
        $crate::commands::CommandsMock::run
            .next_call(::unimock::matching!(
                (command) if $crate::install::bun_install_fixture::selecting(command, $folder)
            ))
            .returns($result)
    };
}
pub(crate) use select;

/// The locked Bun install in a folder of the copy.
macro_rules! install {
    ($folder:literal, $result:expr) => {
        $crate::commands::CommandsMock::run
            .next_call(::unimock::matching!(
                (command) if $crate::install::bun_install_fixture::installing(command, $folder)
            ))
            .returns($result)
    };
}
pub(crate) use install;

/// The clock of each command, with time left before the shared deadline.
macro_rules! clock {
    () => {
        ::mokly_git::control::ClockMock::now
            .each_call(::unimock::matching!())
            .returns(::std::time::Duration::ZERO)
    };
}
pub(crate) use clock;

/// The links of the fake file system.
macro_rules! links {
    () => {
        $crate::cache_types::StorageMock::canonical
            .each_call(::unimock::matching!(_))
            .answers(&|_, path| Ok($crate::install::bun_install_fixture::link(path)))
    };
}
pub(crate) use links;

/// The fake file system: the private copy is a link to `real`, as a
/// temporary folder can be, `link` in it is a link to `app`, and `missing`
/// does not exist.
pub(crate) fn link(path: &Path) -> Option<PathBuf> {
    let path = if path == at("link") {
        at("app")
    } else {
        path.to_owned()
    };
    if path == at("missing") {
        return None;
    }
    let real = Path::new(if cfg!(windows) { r"C:\real" } else { "/real" });
    Some(match path.strip_prefix(at("")) {
        Ok(relative) => real.join(relative),
        Err(_) => path,
    })
}

/// Build the Bun roots `roots` with one shared set of fakes, so the order of
/// `calls` holds across the boundaries. No project file of Bun opens.
pub(crate) fn build(roots: &[&str], calls: impl Clause) -> Result<()> {
    let closed = StorageMock::read
        .each_call(matching!(_))
        .answers(&|_, _| Ok(None));
    build_from(roots, Inputs::default(), (closed, calls))
}

/// Build the Bun roots `roots` from the checked base inputs `base`.
pub(crate) fn build_from(roots: &[&str], base: Inputs, calls: impl Clause) -> Result<()> {
    let boundaries = Unimock::new((
        StepsMock::step
            .next_call(matching!(Step::Installing))
            .returns(()),
        StorageMock::copy
            .next_call(matching!(_, _, 1000))
            .returns(Ok(())),
        calls,
    ));
    let request = Request {
        base,
        head: Inputs::default(),
        source_root: "/base".into(),
        unmapped_directories: vec![],
        used_directories: Vec::new(),
        install_scripts: false,
        source_identity: "commit".into(),
        head_root: "/repo".into(),
        configuration: RepoPath::parse("mokly.config.json").unwrap(),
        resolution: ModuleResolution::default(),
    };
    let owner = DependencyTiers {
        steps: Arc::new(boundaries.clone()),
        cache: Arc::new(boundaries.clone()),
        storage: Arc::new(boundaries.clone()),
        commands: Arc::new(boundaries.clone()),
        clock: Arc::new(boundaries.clone()),
        timeout: Duration::from_secs(100),
        install_bytes: 1000,
    };
    let builder: &dyn Builder = &Install {
        request: &request,
        owner: &owner,
        roots: roots.iter().map(|directory| bun(directory)).collect(),
        deadline: Duration::from_secs(100),
        node: None,
    };
    builder.build(&at(""))
}
