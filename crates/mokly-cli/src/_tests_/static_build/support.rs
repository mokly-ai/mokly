//! In-memory catalogue, output, and mock composition for static pipeline tests.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::{Config, ResolvedConfig};
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::discovery::Inventory;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::catalogue::CatalogueModel;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::validation::digest;
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_static::assembly_pass::ViewOutput;
use mokly_static::error::Error;
use mokly_static::filesystem::{self, FilesMock, Identity};
use mokly_static::location::Boundary;
use mokly_static::stage_writer::StageWriter;
use mokly_static::transaction::{Cancellation, OutputTransactions, Transactions};
use unimock::{MockFn, Unimock, matching};

use crate::build::{BuildChanges, BuildError, PassStage, PreparedBuild};
use crate::grammar::{Build, Common};

use super::warning_support::AssemblyCase;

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
pub(super) fn prepared(
    case: Case,
    graph: &Arc<Unimock>,
    stage: Option<&mut dyn PassStage>,
) -> Result<PreparedBuild, BuildError> {
    if case.fail == "render" {
        return Err(BuildError::Viewer);
    }
    let mut changes = BuildChanges::Disabled;
    let mut views = None;
    if case.ready {
        let writer = stage.unwrap().open(graph.as_ref())?;
        changes = super::ready_tests::changes();
        views = Some(ViewOutput::new(writer, graph.clone(), graph.clone()).unwrap());
    }
    Ok(PreparedBuild {
        config: config(),
        generation: graph.clone(),
        changes,
        documents: 1,
        counts: BTreeMap::new(),
        views,
        live: None,
    })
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

pub(super) fn open_stage(
    cancellation: Arc<dyn Cancellation>,
) -> mokly_static::error::Result<StageWriter> {
    let root = if cfg!(windows) {
        Path::new("C:/repo")
    } else {
        Path::new("/repo")
    };
    let namespace = root.join(".mokly-export-reservations");
    let locks = namespace.join("locks");
    let owner = namespace.join(".owner");
    let marker = b"mokly-export-reservations-v1\n";
    let files = Unimock::new((
        FilesMock::project
            .each_call(matching!(_))
            .answers(&|_, path| Ok(path.into())),
        FilesMock::entry
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(if path == owner {
                    Some(filesystem::Entry::File(marker.len() as u64))
                } else if path == root || path == namespace || path == locks {
                    Some(filesystem::Entry::Directory(Identity {
                        native: (1, 1),
                        created: None,
                    }))
                } else {
                    None
                })
            })),
        FilesMock::read
            .some_call(matching!(_, _))
            .returns(Ok(marker.to_vec())),
        FilesMock::mkdir
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        FilesMock::write.some_call(matching!(_, _)).returns(Ok(())),
    ));
    OutputTransactions {
        files: Arc::new(files),
        rename: Arc::new(Unimock::new(())),
    }
    .open(
        &root.join("site"),
        Boundary {
            allowed: root.into(),
            lexical_allowed: None,
            roots: vec![],
            inputs: vec![],
        },
    )?
    .open_stage(cancellation)
}
pub(super) fn warning() -> Warning {
    Warning {
        code: "unused",
        subject: WarningSubject::Entry("home".into()),
        message: MessageText::from(fixed!("unused prop")),
    }
}

#[derive(Clone, Copy, Default)]
pub(super) struct Case {
    pub(super) strict: bool,
    pub(super) fail: &'static str,
    pub(super) stop_fails: bool,
    pub(super) abandon_fails: bool,
    pub(super) cancelled: bool,
    pub(super) warnings: bool,
    pub(super) assembly: AssemblyCase,
    pub(super) ready: bool,
    pub(super) publication: bool,
    pub(super) final_fingerprint_fails: bool,
    pub(super) input_changes: bool,
}
pub(super) fn record(events: &Mutex<Vec<&'static str>>, event: &'static str) {
    events.lock().unwrap().push(event);
}
pub(super) fn step(case: Case, name: &'static str) -> mokly_static::error::Result<()> {
    if name == "install" && case.fail == "interrupted install" {
        Err(Error::Cancelled)
    } else if case.fail == name {
        Err(Error::Invalid { path: name.into() })
    } else {
        Ok(())
    }
}
