//! CLI discovery and compatibility probes use real executable files.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_cli::connect::lines::Reporter;
use mokly_cli::connect::serve::select::{CliProbe, SystemProbe};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
use mokly_link::wire::CliVersion;
use mokly_platform::processes::SystemProcessGroups;
use tempfile::TempDir;

use super::doubles::Recorded;
use super::http::guarded;

#[tokio::test]
async fn connect_probes_the_first_executable_in_the_work_tree() {
    guarded(async {
        let temp = TempDir::new().unwrap();
        let root = temp.path().join("checkout");
        let nested = root.join("tools/nested");
        let probe: &dyn CliProbe = &SystemProbe {
            groups: Arc::new(SystemProcessGroups),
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
        let outer = executable(temp.path(), OPTIONS, 0o700);
        executable(&nested, OPTIONS, 0o600);
        assert_eq!(probe.candidate(&nested, &root), None);
        let checkout = executable(&root, OPTIONS, 0o700);
        assert_eq!(probe.candidate(&nested, &root), Some(checkout.clone()));
        assert_eq!(
            probe.compatible(&checkout, &nested, reporter.clone()).await,
            Some(CliVersion::new("2.3.4").unwrap())
        );

        let nearer = executable(&nested, "The docs mention --host-origin", 0o700);
        assert_eq!(probe.candidate(&nested, &root), Some(nearer.clone()));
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

const OPTIONS: &str = "      --host-origin <ORIGIN>";

fn executable(root: &Path, help: &str, mode: u32) -> PathBuf {
    let path = root.join("node_modules/.bin/mokly");
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, format!("#!/bin/sh\ncase \"$*\" in\n  --version) printf '%s\\n' '2.3.4' ;;\n  'serve --help') printf '%s\\n' '{help}' ;;\n  *) exit 1 ;;\nesac\n")).unwrap();
    fs::set_permissions(&path, fs::Permissions::from_mode(mode)).unwrap();
    path
}
