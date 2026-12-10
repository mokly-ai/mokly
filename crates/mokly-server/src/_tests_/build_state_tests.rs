//! The build state names the pending and the failed views of the current publication
//! beside the rebuild record.

use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::build_state::{
    BuildDiagnostic, BuildStateV1, FailedRebuild, FailedView, PendingView, Rebuild, RebuildState,
};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{DocumentsMock, RenderState};
use crate::build_state::{capture, project};
use crate::evidence::{Completion, RenderRoute};
use crate::publication::PublicationsMock;
use crate::publication_support::snapshot;
use crate::rebuilds::{RebuildRecord, RebuildsMock};

fn route(route: &str, path: &str, viewport: Option<Viewport>, scheme: ColorScheme) -> RenderRoute {
    RenderRoute {
        route: route.into(),
        path: path.into(),
        viewport,
        color_scheme: scheme,
    }
}

fn diagnostic() -> BuildDiagnostic {
    BuildDiagnostic {
        code: "build-invalid".into(),
        text: "[mokly/build-invalid] guide: missing anchor".into(),
    }
}

#[test]
fn the_state_lists_pending_and_failed_views_in_catalogue_order_with_the_record() {
    let documents = Unimock::new((
        DocumentsMock::render_state
            .each_call(matching!("home/index.mobile.html"))
            .returns(Some(RenderState::Pending)),
        DocumentsMock::render_state
            .each_call(matching!("home/index.desktop.html"))
            .returns(Some(RenderState::Pending)),
        DocumentsMock::render_state
            .each_call(matching!("page/index.html"))
            .returns(Some(RenderState::Rendered)),
        DocumentsMock::render_state
            .each_call(matching!("guide/index.dark.html"))
            .returns(Some(RenderState::Failed(Arc::from([diagnostic()])))),
        DocumentsMock::render_state
            .each_call(matching!("guide/index.html"))
            .returns(Some(RenderState::Pending)),
        DocumentsMock::render_state
            .each_call(matching!("other/index.html"))
            .returns(None),
    ));
    let mut current = (*snapshot(0, Arc::new(documents))).clone();
    let mut generation = (*current.generation).clone();
    generation.routes = vec![
        route(
            "home/index.mobile.html",
            "home",
            Some(Viewport::Mobile),
            ColorScheme::Light,
        ),
        route(
            "home/index.desktop.html",
            "home",
            Some(Viewport::Desktop),
            ColorScheme::Light,
        ),
        route("page/index.html", "page", None, ColorScheme::Light),
        route("guide/index.html", "guide", None, ColorScheme::Light),
        route("guide/index.dark.html", "guide", None, ColorScheme::Dark),
        route("other/index.html", "other", None, ColorScheme::Light),
    ];
    current.generation = Arc::new(generation);
    current.index.revision = 7;
    current
        .completed
        .insert("home/index.desktop.html".into(), Completion::Ready);
    let record = RebuildRecord {
        rebuild: Some(Rebuild {
            number: 3,
            state: RebuildState::Running,
        }),
        failed: Some(FailedRebuild {
            number: 2,
            diagnostics: vec![diagnostic()],
        }),
    };
    assert_eq!(
        project(record.clone(), &current),
        BuildStateV1 {
            schema_version: 1,
            revision: 7,
            rebuild: record.rebuild,
            failed_rebuild: record.failed,
            pending_views: vec![
                PendingView {
                    path: "home".into(),
                    viewport: Some(Viewport::Mobile),
                    color_scheme: ColorScheme::Light,
                },
                PendingView {
                    path: "guide".into(),
                    viewport: None,
                    color_scheme: ColorScheme::Light,
                },
            ],
            failed_views: vec![FailedView {
                path: "guide".into(),
                viewport: None,
                color_scheme: ColorScheme::Dark,
                diagnostics: vec![diagnostic()],
            }],
        }
    );
}

#[test]
fn a_rebuild_step_between_the_reads_repeats_them_until_the_record_holds() {
    let failed = RebuildRecord {
        rebuild: Some(Rebuild {
            number: 1,
            state: RebuildState::Failed,
        }),
        failed: Some(FailedRebuild {
            number: 1,
            diagnostics: vec![diagnostic()],
        }),
    };
    let succeeded = RebuildRecord {
        rebuild: Some(Rebuild {
            number: 2,
            state: RebuildState::Succeeded,
        }),
        failed: None,
    };
    let mut adopted = (*snapshot(0, Arc::new(Unimock::new(())))).clone();
    adopted.index.revision = 2;
    let adopted = Arc::new(adopted);
    // Rebuild 2 publishes its catalogue and ends between the first two record reads.
    let reads = Unimock::new((
        RebuildsMock::record.next_call(matching!()).returns(failed),
        PublicationsMock::current
            .next_call(matching!())
            .returns(adopted.clone()),
        RebuildsMock::record
            .next_call(matching!())
            .returns(succeeded.clone()),
        PublicationsMock::current
            .next_call(matching!())
            .returns(adopted.clone()),
        RebuildsMock::record
            .next_call(matching!())
            .returns(succeeded.clone()),
    ));

    let (record, current) = capture(&reads, &reads);

    assert_eq!(
        (record, current.index.revision),
        (succeeded, 2),
        "the answer pairs the failure of rebuild 1 with the catalogue of rebuild 2"
    );
}
