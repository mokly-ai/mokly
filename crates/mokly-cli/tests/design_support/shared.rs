//! Every shared sheet uses exact per-view evidence and an exact changed-entry union.

use std::path::Path;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};
use mokly_model::review::EntryChangeReason;
use mokly_model::review_order;
use mokly_model::usage::CatalogueUsage;

use super::native::Session;
use super::scopes::{self, SHEETS, Scopes};
use super::{edit, matrix, text};

use super::matrix::{CHIP, TOP};

const TOKENS: &str = "styles/tokens.css";

pub fn run(root: &Path, session: &Session, scopes: &Scopes) {
    let edits: Vec<_> = SHEETS.iter().map(|&path| {
        (path, format!(
            "{}\n.m9-absent {{ outline-color: rgb(1, 2, 3); }}\nbody {{ outline-color: rgb(4, 5, 6); }}\n.fixture-search-bar {{ outline-color: rgb(7, 8, 9); }}\n",
            text(root, path)
        ))
    }).collect();
    edit(
        root,
        session,
        "every shared sheet with three rule statuses",
        &edits,
        &|result| check(result, scopes),
    );
    let tokens = text(root, TOKENS);
    let spacing = "--fixture-spacing: 8px";
    assert_eq!(tokens.matches(spacing).count(), 1);
    edit(
        root,
        session,
        "global token traced to its readers",
        &[(TOKENS, tokens.replace(spacing, "--fixture-spacing: 9px"))],
        &|result| {
            let expected = [
                "components/chip",
                "components/chip/default",
                "components/chip/inactive",
                "components/search-bar",
                "components/search-bar/default",
                "components/search-bar/picker",
                "components/search-bar/search",
                "screens/finish",
            ];
            matrix::changed(result, &expected.map(str::to_owned));
            insta::with_settings!({
                description => "Consumers of the two components that --fixture-spacing changes, by usage",
            }, {
                matrix::affected(result, "global_token_readers");
            });
            check_token(result, scopes, &token_readers);
        },
    );
    edit(
        root,
        session,
        "global token without a reader",
        &[(TOKENS, format!("{tokens}\n:root {{ --m9-token: 1; }}\n"))],
        &|result| {
            matrix::changed(result, &[]);
            assert!(result.review.affected.is_empty());
            check_token(result, scopes, &|_| vec![]);
        },
    );
}

/// The rules that read `--fixture-spacing` and match an element of the entry.
fn token_readers(path: &str) -> Vec<(&'static str, EvidenceOwner)> {
    let chip = (
        ".fixture-chip",
        EvidenceOwner::Component { path: CHIP.into() },
    );
    let bar = (
        ".fixture-search-bar",
        EvidenceOwner::Component { path: TOP.into() },
    );
    match path {
        "components/chip"
        | "components/chip/default"
        | "components/chip/inactive"
        | "components/picker" => vec![chip],
        "components/search-bar/picker" => vec![chip, bar],
        "components/search-bar"
        | "components/search-bar/default"
        | "components/search-bar/search"
        | "screens/start"
        | "screens/start/failed"
        | "screens/start/loading" => vec![bar],
        "screens/finish" => vec![("h1", EvidenceOwner::Entry)],
        _ => vec![],
    }
}

/// Compare the records of every view that links the tokens. Such a view holds one
/// record for each matching reader, or one excluded record without a match.
fn check_token(
    result: &ComparisonResult,
    scopes: &Scopes,
    readers: &dyn Fn(&str) -> Vec<(&'static str, EvidenceOwner)>,
) {
    let stylesheet = scopes::route(TOKENS);
    let record = |selector: &str, status, owner| RuleEvidence {
        stylesheet: stylesheet.clone(),
        selector: selector.into(),
        status,
        owner,
    };
    let entries = &result.after.catalogue().model.entries;
    let mut expected: Vec<_> = result
        .after
        .plans()
        .values()
        .map(|plan| (&entries[plan.entry].metadata.path, &plan.route))
        .filter(|(path, _)| !scopes[*path].is_empty())
        .map(|(path, route)| {
            let mut rules: Vec<_> = readers(path)
                .into_iter()
                .map(|(selector, owner)| record(selector, RuleStatus::Matched, owner))
                .collect();
            if rules.is_empty() {
                rules.push(record("", RuleStatus::Excluded, EvidenceOwner::Entry));
            }
            (path, route, rules)
        })
        .collect();
    let mut actual = Vec::new();
    for entry in &result.entries {
        for view in &entry.documents {
            assert!(view.evidence.resources.is_empty(), "{}", entry.path);
            if !view.evidence.rules.is_empty() {
                let route = view.after_route.as_ref().unwrap();
                actual.push((&entry.path, route, view.evidence.rules.clone()));
            }
        }
        let reasons = if entry.included {
            vec![EntryChangeReason::Dependency {
                path: stylesheet.clone(),
            }]
        } else {
            vec![]
        };
        assert_eq!(entry.reasons, reasons, "{}", entry.path);
    }
    expected.sort_by_key(|(path, route, _)| (*path, *route));
    actual.sort_by_key(|(path, route, _)| (*path, *route));
    assert_eq!(actual, expected);
}

fn check(result: &ComparisonResult, scopes: &Scopes) {
    let expected: Vec<_> = scopes
        .iter()
        .filter(|(_, sheets)| !sheets.is_empty())
        .map(|(path, _)| path.clone())
        .collect();
    matrix::changed(result, &expected);
    matrix::affected(result, "top_bar_shared_rules");
    assert!(
        result
            .review
            .affected
            .iter()
            .all(|record| record.changed_component_id == TOP),
        "unresolved rules add no affected components"
    );
    for entry in &result.entries {
        let mut reasons: Vec<_> = if entry.included {
            scopes[&entry.path]
                .iter()
                .map(|sheet| scopes::route(sheet))
                .collect()
        } else {
            vec![]
        };
        reasons.sort();
        let mut actual: Vec<_> = entry
            .reasons
            .iter()
            .map(|reason| match reason {
                EntryChangeReason::Dependency { path } => path.clone(),
                other => panic!("unexpected reason for {}: {other:?}", entry.path),
            })
            .collect();
        actual.sort();
        assert_eq!(actual, reasons, "{}", entry.path);
        for view in &entry.documents {
            let route = view.after_route.as_ref().unwrap();
            let artifact = result.after.render(route).unwrap();
            let usage = &artifact.document.as_ref().unwrap().usage;
            let top = entry.path == TOP
                || entry.path.starts_with(&format!("{TOP}/"))
                || matches!(usage, CatalogueUsage::Ready { instances, .. } if instances.iter().any(|instance| instance.component_id == TOP));
            let mut rules = Vec::new();
            for sheet in &scopes[&entry.path] {
                let stylesheet = scopes::route(sheet);
                for (selector, status, owner) in [
                    (".m9-absent", RuleStatus::Excluded, EvidenceOwner::Entry),
                    ("body", RuleStatus::Unresolved, EvidenceOwner::Entry),
                    (
                        ".fixture-search-bar",
                        RuleStatus::Matched,
                        EvidenceOwner::Component { path: TOP.into() },
                    ),
                ] {
                    let expected = if status == RuleStatus::Excluded
                        || (status == RuleStatus::Matched && !top)
                    {
                        vec![]
                    } else {
                        vec![RuleEvidence {
                            stylesheet: stylesheet.clone(),
                            selector: selector.into(),
                            status,
                            owner,
                        }]
                    };
                    let actual: Vec<_> = view
                        .evidence
                        .rules
                        .iter()
                        .filter(|rule| rule.stylesheet == stylesheet && rule.selector == selector)
                        .cloned()
                        .collect();
                    assert_eq!(
                        actual, expected,
                        "{} {route} {sheet} {selector}",
                        entry.path
                    );
                    rules.extend(expected);
                }
            }
            rules.sort_by_key(review_order::rule_key);
            assert_eq!(view.evidence.rules, rules, "{} {route}", entry.path);
            assert!(view.evidence.resources.is_empty(), "{} {route}", entry.path);
        }
    }
}
