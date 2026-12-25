//! A stylesheet that moved frames split or merge lists only the rules of its own frame.

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::evidence::RuleStatus;

use super::engine_support::entry;
use super::moved_screen::{declared, frame};

/// The stylesheet and the selector of each rule that matches in a view.
fn matched(result: &ComparisonResult) -> Vec<(&str, &str)> {
    entry(result, "new").views[0]
        .rules
        .iter()
        .filter(|rule| rule.status != RuleStatus::Excluded)
        .map(|rule| (rule.stylesheet.as_str(), rule.selector.as_str()))
        .collect()
}

#[test]
fn a_rule_matches_only_in_the_frame_that_loads_its_stylesheet_pair() {
    let page = |body: &str| format!("<link rel=\"stylesheet\" href=\"x.css\">{body}");
    let [one, two] = [page("<q>One</q>"), page("<p>Two</p>")];
    for (left, right, expected) in [
        ("p{color:red}", "p{color:blue}", &[][..]),
        (
            "q{color:red}p{color:blue}",
            "p{color:blue}",
            &[("static/new/x.css", "q")],
        ),
    ] {
        let result = declared(
            &[
                ("left/one.html", &one),
                ("left/x.css", left),
                ("right/two.html", &two),
                ("right/x.css", right),
                ("new/one.html", &one),
                ("new/two.html", &two),
                ("new/x.css", "p{color:blue}"),
            ],
            &[frame("left/one.html"), frame("right/two.html")].concat(),
            &[frame("new/one.html"), frame("new/two.html")].concat(),
        );
        assert_eq!(matched(&result), expected, "{left}");
    }
}

#[test]
fn a_rule_of_one_split_stylesheet_never_matches_in_the_other_frame() {
    let page = |body: &str| format!("<link rel=\"stylesheet\" href=\"x.css\">{body}");
    let [one, two] = [page("<q>One</q>"), page("<p>Two</p>")];
    let result = declared(
        &[
            ("old/one.html", &one),
            ("old/two.html", &two),
            ("old/x.css", "q{color:red}"),
            ("left/one.html", &one),
            ("left/x.css", "q{color:red}"),
            ("right/two.html", &two),
            ("right/x.css", "q{color:blue}"),
        ],
        &[frame("old/one.html"), frame("old/two.html")].concat(),
        &[frame("left/one.html"), frame("right/two.html")].concat(),
    );
    assert!(matched(&result).is_empty());
}

#[test]
fn each_split_stylesheet_lists_only_the_rules_whose_text_or_image_changed() {
    let page = |body: &str| {
        format!("<link rel=\"stylesheet\" href=\"x.css\"><p>{body}</p><q>Quote</q><b>Bold</b>")
    };
    let [one, two] = ["One", "Two"].map(page);
    let style = |color: &str| {
        format!(
            "@import \"y.css\";p{{background:url(a.svg)}}q{{background:url(b.svg)}}b{{color:{color}}}"
        )
    };
    let [red, green, blue] = ["red", "green", "blue"].map(style);
    let import = "i{color:red}";
    let result = declared(
        &[
            ("old/one.html", &one),
            ("old/two.html", &two),
            ("old/x.css", &red),
            ("old/y.css", import),
            ("old/a.svg", "one"),
            ("old/b.svg", "two"),
            ("left/one.html", &one),
            ("left/x.css", &green),
            ("left/y.css", import),
            ("left/a.svg", "one"),
            ("left/b.svg", "two"),
            ("right/two.html", &two),
            ("right/x.css", &blue),
            ("right/y.css", import),
            ("right/a.svg", "one"),
            ("right/b.svg", "three"),
        ],
        &[frame("old/one.html"), frame("old/two.html")].concat(),
        &[frame("left/one.html"), frame("right/two.html")].concat(),
    );
    assert_eq!(
        matched(&result),
        [
            ("static/left/x.css", "b"),
            ("static/right/x.css", "b"),
            ("static/right/x.css", "q")
        ]
    );
}
