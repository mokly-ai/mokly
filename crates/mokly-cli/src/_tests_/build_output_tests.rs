//! Inner diagnostic tags are omitted only when the outer code is the same, and
//! a short secret never changes Mokly's words or counts.

use std::path::Path;

use mokly_catalogue::diagnostic::{self, Issue, Warning, WarningSubject};
use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::cache::Artifact;
use mokly_graph::document_codec::EncodedView;
use mokly_html::composition::Composed;
use mokly_html::{controls, parse};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::usage::CatalogueUsage;

use crate::build::BuildError;
use crate::build_output::{failure, failure_diagnostics, warnings};
use crate::output::{Mode, Style};
use crate::redaction::Redactor;

#[test]
fn configuration_tags_survive_inside_build_failures() {
    for mode in [Mode::Plain, Mode::Rich] {
        let style = Style {
            mode,
            color: false,
            ascii: false,
            columns: 200,
        };
        let issue = || {
            Issue::new(
                diagnostic::Code::ConfigInvalid,
                MessageText::from(fixed!("invalid inventoried source ")).input("bad"),
            )
        };
        let build = BuildError::Catalogue {
            source: CatalogueError::Invalid {
                issues: vec![issue()],
                warnings: Vec::new(),
            },
        };
        let text = failure(&style, &build, &Redactor::default(), Path::new("/repo"));
        assert!(text.contains("[mokly/build-invalid]"), "{text}");
        assert!(
            text.contains("[mokly/config-invalid] invalid inventoried source bad"),
            "{text}"
        );
        let config = BuildError::Catalogue {
            source: CatalogueError::Config(issue()),
        };
        let text = failure(&style, &config, &Redactor::default(), Path::new("/repo"));
        assert_eq!(text.matches("[mokly/config-invalid]").count(), 1, "{text}");
        if mode == Mode::Plain {
            assert_eq!(
                text,
                "[mokly/config-invalid] invalid inventoried source bad\n"
            );
        }
    }
}

#[test]
fn build_warning_subjects_escape_controls_and_redact_secrets_in_both_modes() {
    for mode in [Mode::Plain, Mode::Rich] {
        let style = Style {
            mode,
            color: false,
            ascii: false,
            columns: 200,
        };
        let redactor = Redactor::collect(&[], Some("secret-token"));
        for (subject, printed) in [
            (
                WarningSubject::Route("home/index.html".into()),
                "home/index.html",
            ),
            (WarningSubject::Entry("home".into()), "entry \"home\""),
            (
                WarningSubject::Component("ui/action".into()),
                "component \"ui/action\"",
            ),
            (WarningSubject::Folder(String::new()), "folder \"\""),
            (
                WarningSubject::Configuration("tools/mokly.json".into()),
                "configuration \"tools/mokly.json\"",
            ),
        ] {
            let text = warnings(
                &style,
                &[Warning {
                    code: "html-unused-props",
                    subject,
                    message: MessageText::new().input("ignored secret-token\n\u{1b}\u{85}"),
                }],
                &redactor,
            );
            let prefix = if mode == Mode::Plain {
                "[mokly/warning]"
            } else {
                "  !"
            };
            assert_eq!(
                text,
                format!("{prefix} {printed}: ignored [redacted]\\u000a\\u001b\\u0085\n")
            );
        }
    }
}

#[test]
fn build_warning_strict_failures_count_all_but_base_dependencies_in_both_numbers() {
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    for (count, noun) in [(1, "warning"), (2, "warnings")] {
        let mut records: Vec<_> = (0..count)
            .map(|index| Warning {
                code: "html-unused-props",
                subject: WarningSubject::Entry(format!("entry-{index}")),
                message: MessageText::from(fixed!("unused prop")),
            })
            .collect();
        records.push(Warning {
            code: "base-dependencies",
            subject: WarningSubject::Configuration("mokly.config.json".into()),
            message: MessageText::from(fixed!("Base dependencies differ.")),
        });
        assert_eq!(
            warnings(&style, &records, &Redactor::default())
                .matches("[mokly/warning]")
                .count(),
            count + 1
        );
        assert_eq!(
            failure(
                &style,
                &BuildError::Strict { warnings: records },
                &Redactor::default(),
                Path::new("/repo"),
            ),
            format!("[mokly/build-invalid] {count} build {noun} with --strict\n")
        );
    }
}

#[test]
fn short_secrets_leave_build_error_words_and_counts_unchanged() {
    let strict = BuildError::Strict {
        warnings: (0..3)
            .map(|index| Warning {
                code: "html-unused-props",
                subject: WarningSubject::Entry(format!("entry-{index}")),
                message: MessageText::from(fixed!("unused prop")),
            })
            .collect(),
    };
    for (case, error, secret, detail) in [
        ("cancelled", BuildError::Cancelled, "e", "build cancelled"),
        ("strict", strict, "3", "3 build warnings with --strict"),
    ] {
        let redactor = Redactor::collect(&[], Some(secret));
        let plain = Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        };
        assert_eq!(
            failure_diagnostics(&plain, &error, &redactor),
            format!("[mokly/build-invalid] {detail}\n"),
            "{case}"
        );
        let rich = Style {
            mode: Mode::Rich,
            ..plain
        };
        assert_eq!(
            failure_diagnostics(&rich, &error, &redactor),
            format!(
                "✖ The catalogue could not be built.  [mokly/build-invalid]\n  {detail}\n  Fix the reported catalogue source and retry.\n"
            ),
            "{case}"
        );
    }
}

#[test]
fn short_secret_leaves_build_warning_words_unchanged() {
    let warning = Warning {
        code: "html-unused-props",
        subject: WarningSubject::Component("hero".into()),
        message: MessageText::new().input("unused prop here"),
    };
    let redactor = Redactor::collect(&[], Some("e"));
    for (mode, prefix) in [(Mode::Plain, "[mokly/warning]"), (Mode::Rich, "  !")] {
        let style = Style {
            mode,
            color: false,
            ascii: false,
            columns: 80,
        };
        assert_eq!(
            warnings(&style, std::slice::from_ref(&warning), &redactor),
            format!(
                "{prefix} component \"h[redacted]ro\": unus[redacted]d prop h[redacted]r[redacted]\n"
            ),
            "{mode:?}"
        );
    }
}

#[test]
fn short_secret_leaves_the_words_of_a_produced_warning_unchanged() {
    let mut nodes = parse::html(DeliveredHtml::fragment(
        "<label><span to=\"home\">Go</span></label>",
    ));
    let records = controls::adapt(&mut nodes, "home/index.html").unwrap();
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    assert_eq!(
        warnings(&style, &records, &Redactor::collect(&[], Some("e"))),
        "[mokly/warning] hom[redacted]/ind[redacted]x.html: MockLink child control is inside <lab[redacted]l>; one click or key press has two targets\n"
    );
}

fn assert_warning_terminal_text(records: &[Warning], line: &str) {
    for (mode, prefix) in [(Mode::Plain, "[mokly/warning]"), (Mode::Rich, "  !")] {
        let style = Style {
            mode,
            color: false,
            ascii: false,
            columns: 240,
        };
        assert_eq!(
            warnings(&style, records, &Redactor::default()),
            format!("{prefix} {line}\n")
        );
    }
}

#[test]
fn stylesheet_extglob_warning_has_exact_plain_and_rich_terminal_text() {
    let warning = Warning {
        code: "stylesheet-extglob",
        subject: WarningSubject::Configuration("tools/mokly.json".into()),
        message: MessageText::new().input("stylesheet match \"@(a|b)\" uses unsupported extglob syntax. Use brace alternatives such as \"{a,b}\" instead."),
    };
    assert_warning_terminal_text(
        &[warning],
        "configuration \"tools/mokly.json\": stylesheet match \"@(a|b)\" uses unsupported extglob syntax. Use brace alternatives such as \"{a,b}\" instead.",
    );
}

#[test]
fn stored_vite_replaced_setting_warning_has_exact_plain_and_rich_terminal_text() {
    let warning = Warning {
        code: "vite-replaced-setting",
        subject: WarningSubject::Configuration("tools/mokly.json".into()),
        message: MessageText::from(fixed!(
            "setting \"moduleResolution.conditions\" has no effect under the Vite adapter, because the Vite setup replaces it. Remove it, or move it to the Vite setup."
        )),
    };
    let artifact = Artifact {
        bytes: Vec::new(),
        content_type: "text/html; charset=utf-8".into(),
        fragment: None,
        document: Some(Composed {
            tree: Vec::new(),
            usage: CatalogueUsage::Unavailable,
            warnings: vec![warning.clone()],
            resources: Vec::new(),
            components: Vec::new(),
            links: Vec::new(),
            repository_loads: Default::default(),
        }),
    };
    let encoded = EncodedView::encode(&artifact).unwrap();
    let mut record = [0; 4096];
    let length = encoded.write_stored(&mut record, None).unwrap();
    assert!(length.is_some(), "the warning must allow document storage");
    let restored = EncodedView::from_stored(&record[..length.unwrap()]).unwrap();
    let restored_warnings = restored.restore().unwrap().document.unwrap().warnings;
    assert_eq!(restored_warnings, [warning]);
    assert_warning_terminal_text(
        &restored_warnings,
        "configuration \"tools/mokly.json\": setting \"moduleResolution.conditions\" has no effect under the Vite adapter, because the Vite setup replaces it. Remove it, or move it to the Vite setup.",
    );
}
