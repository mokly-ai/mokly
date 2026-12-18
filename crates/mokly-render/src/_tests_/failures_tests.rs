//! The diagnostic of a render failure gives Mokly's words as fixed parts and
//! each value as an input part.

use mokly_model::fixed;
use mokly_model::message_text::MessagePart;

use crate::error::{DependencyFailure, RenderError};

#[test]
fn a_missing_dependency_gives_its_words_fixed_and_its_values_as_input() {
    let error = RenderError::Dependency {
        stylesheet: "styles/app.css".into(),
        plugin: "tailwind".into(),
        path: "theme/tokens.css".into(),
        reason: DependencyFailure::File,
    };
    let diagnostic = error.diagnostic().unwrap();
    assert_eq!(
        diagnostic.message.parts(),
        [
            MessagePart::Fixed(fixed!("PostCSS plugin ")),
            MessagePart::Input("tailwind".into()),
            MessagePart::Fixed(fixed!(" reported a missing dependency for ")),
            MessagePart::Input("styles/app.css".into()),
            MessagePart::Fixed(fixed!(": ")),
            MessagePart::Input("theme/tokens.css".into()),
            MessagePart::Fixed(fixed!("; make it a regular file or correct the plugin")),
        ]
    );
}
