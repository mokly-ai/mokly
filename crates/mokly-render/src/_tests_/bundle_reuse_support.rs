//! The definitions and the fresh bundle result of the reuse tests.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_sidecar::compiled::{CompiledGeneration, ReuseEvidence};
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::results;

pub(super) fn definitions() -> Definitions {
    Definitions {
        screens: vec![],
        pages: vec![],
        use_cases: vec![],
        folders: vec![],
        components: vec![],
        stories: vec![],
        story_registrations: None,
        repository_loads: None,
        diagnostics: vec![],
    }
}

/// A new result with this reuse evidence.
pub(super) fn fresh(evidence: ReuseEvidence) -> results::Bundle {
    results::Bundle {
        read_states: None,
        plan: None,
        generation: "fresh".into(),
        epoch: 9,
        already_described: false,
        cache: None,
        reused: false,
        modules: Default::default(),
        unmapped_dependency_directories: None,
        compiled: Arc::new(CompiledGeneration {
            toolchain: "fixture".into(),
            content_inputs: None,
            metadata_identity: None,
            reuse_evidence: Arc::new(evidence),
            identity: "fresh".into(),
            code: String::new(),
            vite: None,
            runtime_key: "fresh".into(),
            dependency_roots: vec![],
            css_modules: vec![],
            sources: BTreeMap::new(),
            peers: BTreeMap::new(),
            storybook_react: Default::default(),
            storybook_previews: Default::default(),
            root_modules: Default::default(),
            import_links: Vec::new(),
            inputs: BTreeMap::new(),
            metadata_inputs: BTreeMap::new(),
            input_directories: BTreeMap::new(),
            metadata_directories: BTreeMap::new(),
            template_imports: Vec::new(),
            template_starts: Default::default(),
            passed_folders: Default::default(),
            limited_places: Default::default(),
            unmapped_dependency_directories: None,
        }),
    }
}
