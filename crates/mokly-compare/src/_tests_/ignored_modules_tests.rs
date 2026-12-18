//! The warning of a loaded module that a later base cannot load keeps each
//! path and package raw for the redactor, and prints each of their control
//! characters escaped. The list of all warnings needs a Git repository and a
//! render generation, so these tests read the text of one warning.

use mokly_git::identity::RepoPath;
use mokly_git::repository::WorkingPathStatus;
use mokly_model::message_text::MessagePart;

use super::message;

#[test]
fn module_warning_keeps_each_value_raw_and_prints_its_controls_escaped() {
    let directory = || RepoPath::parse("vendor/to\tken").unwrap();
    let cases = [
        (
            "nested repository",
            message(
                "vendor/to\tken/a.css",
                &WorkingPathStatus::NestedRepository(directory()),
                None,
            ),
            "module vendor/to\tken/a.css is inside the nested repository vendor/to\tken, so a later base cannot load it",
            "module vendor/to\\u0009ken/a.css is inside the nested repository vendor/to\\u0009ken, so a later base cannot load it",
        ),
        (
            "submodule",
            message(
                "vendor/to\tken/a.css",
                &WorkingPathStatus::Submodule(directory()),
                None,
            ),
            "module vendor/to\tken/a.css is inside the submodule vendor/to\tken, so a later base cannot load it",
            "module vendor/to\\u0009ken/a.css is inside the submodule vendor/to\\u0009ken, so a later base cannot load it",
        ),
        (
            "ignored module with a package hint",
            message(
                "to\tken.css",
                &WorkingPathStatus::Ignored,
                Some("@to\tken/ui"),
            ),
            "module to\tken.css is ignored by Git, so a later base cannot load it; set moduleResolution.sourcePackages for @to\tken/ui",
            "module to\\u0009ken.css is ignored by Git, so a later base cannot load it; set moduleResolution.sourcePackages for @to\\u0009ken/ui",
        ),
    ];
    for (case, text, raw, printed) in cases {
        let text = text.unwrap();
        let read: String = text.parts().iter().map(MessagePart::text).collect();
        assert_eq!(read, raw, "{case}");
        assert_eq!(text.joined(), printed, "{case}");
    }
}
