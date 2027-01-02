//! Real catalogue issues have the exact watched location and code layout.

use std::path::Path;

use chrono::NaiveTime;
use mokly_catalogue::diagnostic::{Code, Issue};
use mokly_catalogue::error::CatalogueError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_watch::event::{Action, Batch, Event, Kind};

use crate::build::BuildError;
use crate::computed_values::ClockTime;
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};
use crate::watch_diagnostics::diagnostics;
use crate::watch_output;

#[test]
fn invalid_catalogue_issues_print_the_location_before_their_own_code() {
    let failure = BuildError::Catalogue {
        source: CatalogueError::Invalid {
            warnings: vec![],
            issues: vec![
                Issue::new(
                    Code::HtmlElement,
                    MessageText::from(fixed!("unknown element ")).input("ui-hero"),
                )
                .at(SourceLocation {
                    path: "specs/home.screen.html".into(),
                    line: 12,
                    column: 5,
                    export: None,
                }),
            ],
        },
    };
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 200,
    };
    assert_eq!(
        diagnostics(&style, &failure, &Redactor::default()),
        "specs/home.screen.html:12:5 [mokly/html-element] unknown element ui-hero\n"
    );
}

#[test]
fn a_location_list_keeps_its_lines_and_another_message_stays_on_one_line() {
    let list = MessageText::from(fixed!("path "))
        .input("screens/home")
        .fixed(fixed!(" is defined twice:"))
        .fixed(fixed!("\n  "))
        .input("specs/a-folder-with-a-long-name/home.screen.html")
        .fixed(fixed!("\n  "))
        .input("specs/home.screen.html");
    let failure = BuildError::Catalogue {
        source: CatalogueError::Invalid {
            warnings: vec![],
            issues: vec![
                Issue::new(Code::DuplicatePath, list),
                Issue::new(
                    Code::HtmlElement,
                    MessageText::from(fixed!("unknown element ")).input("ui\nhero"),
                ),
            ],
        },
    };
    let style = Style {
        mode: Mode::Rich,
        color: false,
        ascii: false,
        columns: 60,
    };
    let redactor = Redactor::default();
    let mut batch = Batch::default();
    batch.insert(
        Event::new("/repo/specs/home.screen.html".into(), Kind::File),
        Action::Rebuild,
    );
    assert_eq!(
        watch_output::failure(
            &style,
            &batch,
            Path::new("/repo"),
            ClockTime(NaiveTime::from_hms_opt(12, 5, 31).unwrap()),
            &SafeText::default(),
            &diagnostics(&style, &failure, &redactor),
            &redactor,
        ),
        [
            "  12:05:31  ✖ specs/home.screen.html",
            "            [mokly/duplicate-path] path screens/home is def…",
            "              specs/a-folder-with-a-long-name/home.screen.h…",
            "              specs/home.screen.html",
            "            [mokly/html-element] unknown element ui\\u000ahe…",
            "            The last good catalogue is still being served.",
            "",
        ]
        .join("\n")
    );
}
