//! CLI discovery and compatibility probes use real executable files.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::sync::Arc;
use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::connect::checkout::Checkout;
use mokly_cli::connect::lines::Reporter;
use mokly_cli::connect::serve::select::{CliProbe, SystemProbe, candidate_folders};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_link::wire::CliVersion;
use mokly_platform::processes::SystemProcessGroups;
use serde_json::json;
use tempfile::TempDir;
use tokio::time::advance;

use super::doubles::{Recorded, prepared};
use super::http::guarded;

#[tokio::test]
async fn connect_probes_the_first_executable_in_the_work_tree() {
    guarded(async {
        let temp = TempDir::new().unwrap();
        let root = temp.path().canonicalize().unwrap().join("checkout");
        let nested = root.join("tools/nested");
        let probe: &dyn CliProbe = &SystemProbe {
            groups: Arc::new(SystemProcessGroups),
            folders: configured_folders(&root, &["packages/cli"], None),
            install_done: None,
            wait_for_install: false,
        };
        let reporter = Arc::new(Reporter::new(
            Arc::new(Recorded::default()),
            Style {
                mode: Mode::Plain,
                color: false,
                ascii: false,
                columns: 80,
            },
            Redactor::default(),
        ));
        let outer = executable(root.parent().unwrap(), OPTIONS, 0o700);
        executable(&nested, OPTIONS, 0o600);
        executable(&root.join("packages/cli"), OPTIONS, 0o700);
        assert_eq!(probe.candidate(), None);
        let configured = executable(&nested.join("packages/cli"), OPTIONS, 0o700);
        assert_eq!(probe.candidate(), Some(configured));
        let checkout = executable(&root, OPTIONS, 0o700);
        assert_eq!(probe.candidate(), Some(checkout.clone()));
        assert_eq!(
            probe.compatible(&checkout, &nested, reporter.clone()).await,
            Some(CliVersion::new("2.3.4").unwrap())
        );

        let nearer = executable(&nested, "The docs mention --host-origin", 0o700);
        assert_eq!(probe.candidate(), Some(nearer.clone()));
        assert_eq!(
            probe.compatible(&nearer, &nested, reporter.clone()).await,
            None
        );
        fs::write(&nearer, "#!/bin/sh\n printf '%s\\n' 'version 2.3.4'\n").unwrap();
        assert_eq!(probe.compatible(&nearer, &nested, reporter).await, None);
        assert_ne!(nearer, outer);
    })
    .await;
}

#[test]
fn connect_leaves_out_a_package_root_outside_the_work_tree() {
    let temp = TempDir::new().unwrap();
    let root = temp.path().canonicalize().unwrap().join("checkout");
    let folders = configured_folders(
        &root,
        &["../../../outside", "../../packages/cli"],
        Some("../../.."),
    );
    let expected = ["tools/nested", "tools", "", "packages/cli"];
    assert_eq!(folders, expected.map(|folder| root.join(folder)));
}

#[tokio::test(start_paused = true)]
async fn connect_waits_for_the_host_install_marker() {
    let temp = TempDir::new().unwrap();
    let marker = temp.path().join("install-done");
    let probe = SystemProbe {
        groups: Arc::new(SystemProcessGroups),
        folders: Vec::new(),
        install_done: Some(marker.clone()),
        wait_for_install: false,
    };
    let mut finished = pin!(probe.install_finished());
    assert_eq!(poll!(&mut finished), Poll::Pending);
    for _ in 0..3 {
        advance(Duration::from_secs(1)).await;
        assert_eq!(poll!(&mut finished), Poll::Pending);
    }
    fs::write(marker, []).unwrap();
    advance(Duration::from_secs(1)).await;
    assert_eq!(poll!(&mut finished), Poll::Ready(()));
}

#[tokio::test(start_paused = true)]
async fn connect_ignores_an_existing_relative_install_marker() {
    let marker = PathBuf::from("Cargo.toml");
    assert!(marker.is_file());
    let probe = SystemProbe {
        groups: Arc::new(SystemProcessGroups),
        folders: Vec::new(),
        install_done: Some(marker),
        wait_for_install: true,
    };
    assert!(!probe.wait_for_install());
    let mut finished = pin!(probe.install_finished());
    assert_eq!(poll!(&mut finished), Poll::Pending);
    advance(Duration::from_secs(1)).await;
    assert_eq!(poll!(&mut finished), Poll::Pending);
}

/// Load the configuration `tools/nested/mokly.config.json` of the work tree and give the folders
/// that Connect searches for it.
fn configured_folders(
    root: &Path,
    package_roots: &[&str],
    repository_root: Option<&str>,
) -> Vec<PathBuf> {
    let directory = root.join("tools/nested");
    fs::create_dir_all(&directory).unwrap();
    for package in package_roots {
        fs::create_dir_all(directory.join(package)).unwrap();
        fs::write(directory.join(package).join("package.json"), "{}").unwrap();
    }
    let mut config = json!({
        "roots": [{"dir": "."}],
        "moduleResolution": {"packageRoots": package_roots},
    });
    if let Some(repository_root) = repository_root {
        config["repoRoot"] = repository_root.into();
    }
    fs::write(directory.join("mokly.config.json"), config.to_string()).unwrap();
    let loader: &dyn ConfigLoader = &Loader {
        tree: Arc::new(WorkingTree),
    };
    let config = loader.load(&directory, None).unwrap();
    let checkout = Checkout {
        root: root.into(),
        config: config.file.clone(),
        config_path: "tools/nested/mokly.config.json".into(),
        ..prepared("https://host.example").checkout
    };
    candidate_folders(&checkout, config.package_root_folders())
}

const OPTIONS: &str = "      --host-origin <ORIGIN>";

fn executable(root: &Path, help: &str, mode: u32) -> PathBuf {
    let path = root.join("node_modules/.bin/mokly");
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, format!("#!/bin/sh\ncase \"$*\" in\n  --version) printf '%s\\n' '2.3.4' ;;\n  'serve --help') printf '%s\\n' '{help}' ;;\n  *) exit 1 ;;\nesac\n")).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(mode)).unwrap();
    path
}
