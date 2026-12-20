//! The static writer reports the size warning for the parent of an oversized family.

use std::cell::RefCell;
use std::collections::BTreeMap;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_graph::types::RenderGenerationMock;
use mokly_model::{fixed, fixture_entry_details, readers};
use unimock::{MockFn, Unimock, matching};

use crate::assembly_views_support::reversed;
use crate::identity::finalize;
use crate::stage_support::{active, writer};

#[test]
fn reports_the_parent_component_when_writing_a_family_with_a_large_variant() {
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    let mut details: BTreeMap<_, _> = fixture_entry_details::current()
        .into_iter()
        .map(|detail| (detail.entry.path.clone(), detail))
        .collect();
    let variant = details.get_mut("components/action/default").unwrap();
    variant.details.description = "a".repeat(32 * 1024 * 1024);

    let generation = Unimock::new(
        RenderGenerationMock::schedule_comparison_stream
            .some_call(matching!(_, _))
            .answers(&|_, task, consumer| reversed(task, consumer)),
    );
    let (mut stage, _writes) = writer(active());
    let warnings = RefCell::new(Vec::new());
    finalize(&mut index, &details, &mut stage, &generation, &|warning| {
        warnings.borrow_mut().push(warning);
    })
    .unwrap();

    assert_eq!(
        warnings.into_inner(),
        [Warning {
            code: "detail-size",
            subject: WarningSubject::Component("components/action".into()),
            message: fixed!("Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.").into(),
        }]
    );
}
