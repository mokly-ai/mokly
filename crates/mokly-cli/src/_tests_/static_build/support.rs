//! In-memory catalogue, output, and mock composition for static pipeline tests.

use std::collections::BTreeMap;
use std::sync::Mutex;

use mokly_catalogue::config_types::{Config, ResolvedConfig};
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::discovery::Inventory;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::validation::digest;
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_static::error::Error;

use crate::grammar::{Build, Common};

pub(super) fn config() -> ResolvedConfig {
    ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: vec![],
        roots: vec![],
    }
}
pub(super) fn options() -> Build {
    Build {
        common: Common::default(),
        out: Some("site".into()),
        strict: false,
        no_changes: true,
    }
}
pub(super) fn catalogue() -> PreparedCatalogue {
    PreparedCatalogue {
        model: CatalogueModel {
            entries: vec![],
            sources: vec!["specs/home.screen.html".into()],
            folders: vec![],
            color_schemes: vec![],
        },
        inventory: Inventory::default(),
        templates: BTreeMap::new(),
        documents: BTreeMap::new(),
        slot_fragments: BTreeMap::new(),
        elements: BTreeMap::new(),
        prop_validators: Default::default(),
        javascript: Default::default(),
        dependency_directories: Default::default(),

        warnings: vec![],
    }
}
pub(super) fn artifact() -> Artifact {
    Artifact {
        directory: "/repo/site".into(),
        ownership: Ownership {
            schema_version: EXPORT_OWNERSHIP,
            files: vec![Entry {
                path: "index.html".into(),
                sha256: digest(b"site"),
                size: 4,
            }],
        },
        metadata: None,
    }
}

pub(super) fn warning() -> Warning {
    Warning {
        code: "unused",
        subject: WarningSubject::Entry("home".into()),
        message: "unused prop".into(),
    }
}

/// One scenario. Every render that succeeds opens its stage and writes its views in a pass:
/// by default a head-only pass of a build without Changes.
#[derive(Clone, Copy, Default)]
pub(super) struct Case {
    pub(super) fail: &'static str,
    pub(super) stop_fails: bool,
    pub(super) abandon_fails: bool,
    pub(super) cancelled: bool,
    pub(super) warnings: bool,
    /// The pass has a base side and Changes are ready, unless `head_only_pass` is set.
    pub(super) ready: bool,
    pub(super) publication: bool,
    pub(super) final_fingerprint_fails: bool,
    pub(super) input_changes: bool,
    /// The pass has no base side, its warnings print, and the assembly names its Changes.
    pub(super) head_only_pass: bool,
    pub(super) unavailable: bool,
}

impl Case {
    /// Whether the pass of this scenario has a base side.
    pub(super) fn has_base(self) -> bool {
        self.ready && !self.head_only_pass
    }
}
pub(super) fn record(events: &Mutex<Vec<&'static str>>, event: &'static str) {
    events.lock().unwrap().push(event);
}
pub(super) fn step(case: Case, name: &'static str) -> mokly_static::error::Result<()> {
    if case.fail == name {
        Err(Error::Invalid { path: name.into() })
    } else {
        Ok(())
    }
}
