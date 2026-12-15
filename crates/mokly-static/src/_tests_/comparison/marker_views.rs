//! The before and head views of the marker test. Each route has its own HTML, so
//! that the bytes of a snapshot show which before document the writer wrote.

use mokly_model::axes::Viewport;

/// The path, the viewport of a view or `None` for a page, and the HTML of one route.
pub(super) type View = (&'static str, Option<Viewport>, &'static str);

const DESKTOP: Option<Viewport> = Some(Viewport::Desktop);
const MOBILE: Option<Viewport> = Some(Viewport::Mobile);

/// The routes on both sides, with the same HTML on each side.
const SHARED: [View; 17] = [
    ("equal", DESKTOP, "<p>Equal</p>"),
    (
        "style",
        DESKTOP,
        "<link rel=\"stylesheet\" href=\"../theme.css\"><p>Style</p>",
    ),
    ("embedded", DESKTOP, "<p>Embedded</p>"),
    (
        "embedding",
        DESKTOP,
        concat!(
            "<iframe src='../embedded/index.desktop.html?historical#target'></iframe>",
            "<object data='../object-target/index.html'></object>",
            r#"<iframe srcdoc="<embed src='../srcdoc-target/index.html'>"></iframe>"#,
            "<iframe src='../../wrapper.htm'></iframe>",
            "<iframe src='../../bridge.HTML'></iframe>",
            "<iframe src='../../bridge.shtml'></iframe>",
            "<iframe src='../../frameset.htm'></iframe>",
            "<link rel='stylesheet' href='../../quoted.css'>",
            "<img src='../../picture.pjp'>",
            "<a href='../page/index.html'>Page</a>",
        ),
    ),
    ("object-target", None, "<p>Object target</p>"),
    ("srcdoc-target", None, "<p>Srcdoc target</p>"),
    ("public-target", None, "<p>Public target</p>"),
    ("uppercase-target", None, "<p>Uppercase target</p>"),
    ("shtml-target", None, "<p>SHTML target</p>"),
    ("frame-target", None, "<p>Frame target</p>"),
    ("css-target", None, "<p>CSS target</p>"),
    (
        "framing-page",
        None,
        "<iframe src='../framed-page/index.html'></iframe>",
    ),
    ("framed-page", None, "<p>Framed page</p>"),
    ("page", None, "<p>Page</p>"),
    ("note", None, "<p>Note</p>"),
    ("different-kind", None, "<p>Different kind</p>"),
    ("unrecorded", DESKTOP, "<p>Unrecorded</p>"),
];

/// The views of the base catalogue.
pub(super) fn before() -> Vec<View> {
    [
        SHARED.as_slice(),
        &[
            ("different", DESKTOP, "<p>Before</p>"),
            ("screen", DESKTOP, "<strong>Old component markup</strong>"),
            ("earlier", DESKTOP, "<p>Moved</p>"),
            ("Case", DESKTOP, "<p>Case</p>"),
            ("axes", MOBILE, "<p>Axes</p>"),
            ("old", DESKTOP, "<p>Old</p>"),
        ],
    ]
    .concat()
}

/// The views of the current catalogue.
pub(super) fn head() -> Vec<View> {
    [
        SHARED.as_slice(),
        &[
            ("different", DESKTOP, "<p>After</p>"),
            ("screen", DESKTOP, "<strong>New component markup</strong>"),
            ("moved", DESKTOP, "<p>Moved</p>"),
            ("case", DESKTOP, "<p>Case</p>"),
            ("axes", DESKTOP, "<p>Axes</p>"),
        ],
    ]
    .concat()
}
