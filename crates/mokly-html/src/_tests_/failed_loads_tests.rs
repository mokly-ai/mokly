//! A failed document keeps the repository files that Node loaded for each of its fragments.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use unimock::{MockFn, Unimock, matching};

use crate::composition::{ComposeRequest, Composer, HtmlComposer};
use crate::error::HtmlError;
use crate::fragment::{Fragment, FragmentRendererMock, StoryRenderFailure};

use super::support;

fn loads(files: &[&str]) -> BTreeMap<String, String> {
    files
        .iter()
        .map(|file| ((*file).into(), "bytes".into()))
        .collect()
}

#[test]
fn a_failure_keeps_the_loads_of_its_own_fragment_and_of_each_earlier_one() {
    let thrown = || {
        let error = HtmlError::Runtime {
            source: RuntimeDiagnostic {
                code: RuntimeCode::Render,
                message: MessageText::new().input("broken"),
            },
        };
        Err(error.with_loads(loads(&["late.js"])))
    };
    let failed_story = || {
        Ok(Fragment {
            story_failure: Some(Box::new(StoryRenderFailure {
                story_id: "shared.tsx#Primary".into(),
                name: "Primary".into(),
                reason: "broken".into(),
            })),
            repository_loads: loads(&["late.js"]),
            ..Default::default()
        })
    };
    for last in [thrown(), failed_story()] {
        let catalogue =
            support::prepared("<ui-js label='First'></ui-js><ui-js label='Last'></ui-js>");
        let fragments = Arc::new(Unimock::new((
            FragmentRendererMock::render
                .next_call(matching!(_))
                .returns(Ok(Fragment {
                    html: "<p>First</p>".into(),
                    repository_loads: loads(&["early.js"]),
                    ..Default::default()
                })),
            FragmentRendererMock::render
                .next_call(matching!(_))
                .returns(last),
        )));
        let error = HtmlComposer { fragments }
            .compose(&ComposeRequest {
                catalogue: &catalogue,
                entry: catalogue
                    .model
                    .entries
                    .iter()
                    .find(|entry| entry.metadata.path == "home")
                    .unwrap(),
                viewport: Viewport::Desktop,
                color_scheme: ColorScheme::Light,
                stylesheets: Vec::new(),
                instance_edits: None,
            })
            .err()
            .unwrap();
        assert!(error.to_string().contains("broken"), "{error}");
        assert_eq!(error.repository_loads(), loads(&["early.js", "late.js"]));
    }
}
