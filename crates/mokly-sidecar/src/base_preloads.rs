//! A base process starts outside the installation, so Node cannot find each module that
//! `NODE_OPTIONS` names there. This module gives such a process the addresses of these modules.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::node_options::{Change, NodeOptions, Preload, is_absolute};
use crate::preload_trial::{END, Trial, TrialSide, program, with_options};
use crate::process_factory::NodeFactory;

/// The argument of `dist/sidecar/preload-lookup.js`.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreloadRequest {
    /// The source folder in which a process of the side starts.
    pub(crate) base: String,
    /// The working repository, with the installed packages.
    pub(crate) installation: String,
    /// The modules of `NODE_OPTIONS`, in their order.
    pub(crate) preloads: Vec<Preload>,
    /// The repository files that the modules load in the working repository, for a base.
    pub(crate) loaded: Vec<PathBuf>,
}

/// The answer of `dist/sidecar/preload-lookup.js`.
#[derive(Clone, Debug, Default, Deserialize, Serialize, TS)]
pub(crate) struct PreloadAnswers {
    /// What it found for each module, in their order.
    pub(crate) modules: Vec<PreloadAnswer>,
    /// The options that a base process needs in front of the modules, to find their imports.
    pub(crate) options: Vec<String>,
    /// The options that a trial needs in front of the modules, to tell the files that they load.
    pub(crate) record: Vec<String>,
    /// The files of `loaded` that no commit has, because Git ignores them.
    pub(crate) ignored: Vec<PathBuf>,
}

/// What a side loads for one module.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub(crate) struct PreloadAnswer {
    /// The address that the base process needs in place of the name.
    pub(crate) address: Option<String>,
    /// Whether the commit of the side lacks the file, so that the side has no such module.
    pub(crate) absent: bool,
    /// The path of the file that the side loads, when the repository holds this file.
    pub(crate) file: Option<PathBuf>,
    /// The path of the file, when the repository does not hold it.
    pub(crate) tool: Option<PathBuf>,
}

impl PreloadAnswer {
    fn change(&self) -> Change<'_> {
        match &self.address {
            _ if self.absent => Change::Remove,
            Some(address) => Change::Address(address),
            None => Change::Keep,
        }
    }
}

/// What the processes of a side get.
pub(super) struct SideValue {
    /// The value of `NODE_OPTIONS`, or `None` for the inherited one.
    pub(super) text: Option<String>,
    /// The files that the modules load with it, or `None` when nobody knows all of them.
    pub(super) loads: Option<BTreeSet<PathBuf>>,
}

impl SideValue {
    fn new(text: String, loads: Option<BTreeSet<PathBuf>>) -> Self {
        let text = Some(text);
        Self { text, loads }
    }
}

impl NodeFactory {
    /// The `NODE_OPTIONS` with which a base process gets the modules of its side. It is `None` when
    /// Node gives no answer in time. The inherited value then stays, and Node reports each name that
    /// it cannot find itself.
    pub(super) fn base_value(
        &self,
        side: TrialSide<'_>,
        options: &NodeOptions,
        answers: &PreloadAnswers,
    ) -> Option<SideValue> {
        let changes: Vec<_> = answers.modules.iter().map(PreloadAnswer::change).collect();
        // An absolute name works on each side, and it gives the file of the working tree.
        let fixed: Vec<_> = (options.preloads.iter())
            .map(|preload| is_absolute(&preload.name))
            .collect();
        let of = |which: &dyn Fn(bool, Change<'_>) -> bool| -> Vec<_> {
            (fixed.iter().zip(&changes))
                .map(|(fixed, change)| match which(*fixed, *change) {
                    true => *change,
                    false => Change::Keep,
                })
                .collect()
        };
        let authored = answers.modules.iter().any(|module| module.file.is_some());
        // The modules of packages load the same files on both sides.
        let record: &[String] = if authored { &answers.record } else { &[] };
        let loads = |trial: Trial| {
            if authored {
                trial.loads
            } else {
                Some(BTreeSet::new())
            }
        };
        // A hook of an earlier module can know a name, so an inherited name that works stays.
        let only_fixed = of(&|fixed, _| fixed);
        let text = options.with_changes(&only_fixed);
        let trial = self.trial(side, &[], record, &text)?;
        if trial.starts {
            return Some(SideValue::new(text, loads(trial)));
        }
        let start = &answers.options;
        let text = options.with_changes(&changes);
        let needed = only_fixed.iter().any(|change| *change != Change::Keep);
        if !needed && !authored {
            let text = with_options(&[start], &text);
            return Some(SideValue::new(text, Some(BTreeSet::new())));
        }
        let trial = self.trial(side, start, record, &text);
        // The file of the base can need a package that the installation no longer has.
        if !needed || trial.as_ref()?.starts {
            let text = with_options(&[start], &text);
            return Some(SideValue::new(text, trial.and_then(loads)));
        }
        let text = options.with_changes(&of(&|fixed, change| fixed && change == Change::Remove));
        let text = if self.trial(side, &[], &[], &text)?.starts {
            text
        } else {
            let rest = of(&|fixed, change| !fixed || change == Change::Remove);
            with_options(&[start], &options.with_changes(&rest))
        };
        Some(SideValue::new(text, None))
    }

    /// Ask Node for the modules of `options` as a process that starts in the side finds them.
    pub(super) fn preload_answers(
        &self,
        side: TrialSide<'_>,
        options: &NodeOptions,
        installation: &Path,
        loaded: Vec<PathBuf>,
    ) -> Option<PreloadAnswers> {
        let request = serde_json::to_string(&PreloadRequest {
            base: side.root.to_str()?.to_owned(),
            installation: installation.to_str()?.to_owned(),
            preloads: options.preloads.clone(),
            loaded,
        })
        .ok()?;
        let mut lookup = Command::new(side.node);
        lookup
            .arg("--experimental-import-meta-resolve")
            .args(&options.lookup)
            .arg(program(side.entry, "preload-lookup.js"))
            .arg(request)
            .env_remove("NODE_OPTIONS");
        let answers = self.output(lookup, installation)?;
        serde_json::from_str(answers.strip_suffix(END)?).ok()
    }
}
