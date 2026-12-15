//! The public reason lint reads only the cloud pages that the public path list
//! names; the private task runner checks the other pages.

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::command::CommandSpec;
use crate::error::Error;
use crate::policy::diagnostic::Violation;
use crate::policy::environment::{FilesMock, OutputMock, ReadMock};

use super::{OpenapiCheck, OpenapiValidator};

const LIST: &str =
    "# Public\ndocs/protocol/cloud/rest-api.md\ndocs/protocol/cloud/public-*.md\ndocs/api/**\n";

fn check(public_page: &'static str) -> Result<(), Error> {
    let environment = Arc::new(Unimock::new((
        FilesMock.some_call(matching!()).returns(Ok(vec![
            "docs/protocol/cli.md".into(),
            "docs/protocol/cloud/private-billing.md".into(),
            "docs/protocol/cloud/public-viewer.md".into(),
            "docs/protocol/cloud/rest-api.md".into(),
        ])),
        OutputMock
            .some_call(matching!(_))
            .answers_arc(Arc::new(|_, command: &CommandSpec| {
                assert_eq!(
                    command.display(),
                    "git ls-files --cached --others --exclude-standard -z -- \":(glob)docs/protocol/cloud/rest-api.md\" \":(glob)docs/protocol/cloud/public-*.md\" \":(glob)docs/api/**\""
                );
                Ok("docs/protocol/cloud/rest-api.md\0docs/protocol/cloud/public-viewer.md\0docs/api/openapi.json\0".to_owned())
            })),
        ReadMock.each_call(matching!(_)).answers_arc(Arc::new(move |_, path| Ok(match path.to_str().unwrap() {
            "scripts/split/public-paths.txt" => LIST,
            "docs/api/openapi.json" => r#"{"paths":{},"components":{"schemas":{"Error":{"x-reasons":["unauthenticated"]}}}}"#,
            "docs/protocol/cloud/rest-api.md" => "| `unauthenticated` | `unauthenticated` | 401 | Missing session | — |\n",
            "docs/protocol/cloud/public-viewer.md" => public_page,
            "docs/protocol/cloud/private-billing.md" => "The server returns `billing-locked`.\n",
            "docs/protocol/cli.md" => "The CLI returns `bundle-failed`.\n",
            other => panic!("unexpected read: {other}"),
        }.as_bytes().to_vec()))),
    )));
    OpenapiCheck { environment }.check()
}

#[test]
fn public_reason_lint_checks_the_public_cloud_pages_only() {
    let result = check("The viewer returns `viewer-gone`.\n");
    let Err(Error::Violations(violations)) = result else {
        panic!("expected an unknown reason on the public page: {result:?}");
    };
    assert_eq!(violations, [Violation::OpenapiReason("viewer-gone".into())]);
    check("The viewer returns `unauthenticated`.\n").unwrap();
}
