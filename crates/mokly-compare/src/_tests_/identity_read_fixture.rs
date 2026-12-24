//! One view, its generation, and its builder probe the arena locks at each call.

use std::collections::BTreeMap;
use std::mem;
use std::sync::{Arc, Mutex};

use mokly_graph::closure::{Closure, ClosureBuilderMock};
use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{
    ClosureFacts, ClosureProof, DocumentChecks, HeadValidation, ValidationRead,
};
use mokly_graph::head_walks::{WalkRecord, WalkStep};
use mokly_graph::key::{NodeKind, key};
use mokly_graph::types::{DocumentPlan, RenderGenerationMock};
use mokly_graph::viewer_fonts::ViewerFonts;
use mokly_graph::workers::ValidatedView;
use mokly_html::composition::Composed;
use mokly_html::links::Reference;
use mokly_model::axes::ColorScheme;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::reuse_budget::Resident;
use crate::reuse_optional::Owner;
use crate::validation_head::Head;
use crate::validation_inputs::arena_bytes;

pub(super) const BOUND: usize = 1024 * 1024;
pub(super) const VIEW: &str = "home/index.html";
const SHARED: &str = "static/shared.css";
const GENERATED: &str = "static/mokly-generated/theme.css";
const SAME: ContentIdentity = [1; 32];

/// One call out of the validation, and whether a writer could take every arena lock.
pub(super) type Call = (&'static str, bool);

/// Calls of one view's validation, and the reservation that its next stylesheet read makes.
pub(super) struct Fixture {
    pub(super) resident: Arc<Resident>,
    calls: Arc<Mutex<Vec<Call>>>,
    pub(super) reclaim: Arc<Mutex<bool>>,
    pub(super) admitted: Arc<Mutex<Option<usize>>>,
}

impl Fixture {
    pub(super) fn new() -> Self {
        Self {
            resident: Resident::new(BOUND),
            calls: Arc::default(),
            reclaim: Arc::default(),
            admitted: Arc::default(),
        }
    }

    pub(super) fn arena(&self) -> Owner {
        self.resident.register_optional(arena_bytes()).unwrap()
    }

    pub(super) fn head(&self, previous: Option<&Owner>, current: Option<&Owner>) -> Head {
        let (reads, adopts) = (self.probe(), self.probe());
        let (resident, reclaim, admitted) = (
            self.resident.clone(),
            self.reclaim.clone(),
            self.admitted.clone(),
        );
        let generation = Unimock::new((
            RenderGenerationMock::plans
                .each_call(matching!())
                .returns(BTreeMap::from([(VIEW.to_owned(), plan())])),
            RenderGenerationMock::validation_checks
                .each_call(matching!(_))
                .returns(Some(DocumentChecks::default())),
            RenderGenerationMock::adopt_validation
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, _, _| {
                    adopts("adopt");
                    true
                })),
            RenderGenerationMock::validation_identity
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, kind, _| {
                    let free = reads(match kind {
                        ValidationRead::Policy => "policy",
                        ValidationRead::StaticContent => "stylesheet",
                        ValidationRead::LinkTarget => "link",
                        _ => "membership",
                    });
                    if free
                        && kind != ValidationRead::Policy
                        && mem::take(&mut *reclaim.lock().unwrap())
                    {
                        *admitted.lock().unwrap() =
                            resident.reserve(BOUND).map(|charge| charge.bytes());
                    }
                    Some(SAME)
                })),
        ))
        .no_verify_in_drop();
        let head = Head::new(
            Arc::new(generation),
            self.resident.clone(),
            previous.map(|owner| owner.id),
            current.map(|owner| owner.id),
            false,
        );
        self.calls();
        head
    }

    pub(super) fn builder(&self) -> Unimock {
        let observes = self.probe();
        Unimock::new((
            ClosureBuilderMock::observe
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, _, _| {
                    observes("observe");
                })),
            ClosureBuilderMock::collect_recorded
                .each_call(matching!(_, _, _, _, _))
                .answers(&|_, _, _, _, _, recorder| {
                    recorder.input(ValidationRead::Policy, "");
                    recorder.observe("shared.css");
                    recorder.input(ValidationRead::StaticContent, SHARED);
                    recorder.input(ValidationRead::GeneratedMembership, GENERATED);
                    Ok(Closure::default())
                }),
        ))
        .no_verify_in_drop()
    }

    fn probe(&self) -> impl Fn(&'static str) -> bool + Send + Sync + 'static {
        let (resident, calls) = (self.resident.clone(), self.calls.clone());
        move |name| {
            let free = resident
                .optional
                .try_write()
                .is_ok_and(|arenas| arenas.values().all(|arena| arena.data.try_write().is_ok()));
            calls.lock().unwrap().push((name, free));
            free
        }
    }

    pub(super) fn calls(&self) -> Vec<Call> {
        mem::take(&mut *self.calls.lock().unwrap())
    }

    /// Fill `owner` with the fact and the outputs of the view.
    pub(super) fn keep(&self, owner: &Owner) {
        let head = self.head(None, Some(owner));
        self.closure(&head, ClosureProof::Changed, None);
        head.validated(VIEW, &document(), &view());
    }

    pub(super) fn closure(
        &self,
        head: &Head,
        proof: ClosureProof,
        pass: Option<WalkRecord>,
    ) -> ClosureFacts {
        head.closure(
            VIEW,
            &document(),
            &self.builder(),
            ViewerFonts::Denied,
            proof,
            pass,
        )
        .unwrap()
    }
}

pub(super) fn walk() -> WalkRecord {
    WalkRecord {
        steps: vec![
            WalkStep::Read(ValidationRead::Policy, String::new(), SAME),
            WalkStep::Observe("shared.css".into()),
            WalkStep::Read(ValidationRead::StaticContent, SHARED.into(), SAME),
            WalkStep::Read(ValidationRead::GeneratedMembership, GENERATED.into(), SAME),
        ],
        closure: ClosureFacts::default(),
    }
}

fn plan() -> DocumentPlan {
    DocumentPlan {
        resource_key: "home".into(),
        route: VIEW.into(),
        key: key(NodeKind::Document, &[b"home"]),
        entry: 0,
        viewport: None,
        color_scheme: ColorScheme::Light,
        stylesheets: vec![],
    }
}

pub(super) fn document() -> Composed {
    Composed {
        tree: vec![],
        usage: CatalogueUsage::Ready {
            instances: vec![],
            slots: vec![],
            ranges: vec![],
        },
        warnings: vec![],
        resources: vec![],
        components: vec![],
        links: links(),
    }
}

pub(super) fn view() -> ValidatedView {
    ValidatedView {
        route: VIEW.into(),
        anchors: Default::default(),
        links: links(),
        closure: Default::default(),
        warnings: vec![],
    }
}

fn links() -> Vec<Reference> {
    vec![Reference {
        source_route: VIEW.into(),
        target: "about/index.html".into(),
        fragment: Some("team".into()),
    }]
}
