//! Local instance id collisions and their build warning.

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::usage::ComponentInstanceRecord;

pub(crate) fn first_available<T>(
    base: &str,
    mut placement: impl FnMut(&str) -> Option<T>,
) -> (String, T) {
    let mut id = base.to_owned();
    let mut number = 2;
    loop {
        if let Some(placement) = placement(&id) {
            return (id, placement);
        }
        id = format!("{base}-{number}");
        number += 1;
    }
}

/// The warning of an instance whose id got a number. The hint names the
/// attribute or the key that gives the use its own id.
pub(crate) fn numbered_warning(
    instance: &ComponentInstanceRecord,
    entry: &ModelEntry,
    hint: Fixed,
) -> Warning {
    let mut message = MessageText::from(fixed!("component \""))
        .escaped_input(&instance.component_id, Escape::QuotesAndControls)
        .fixed(fixed!("\" instance \""))
        .escaped_input(&instance.id, Escape::QuotesAndControls)
        .fixed(fixed!("\""));
    if let Some(source) = &instance.source {
        message = message
            .fixed(fixed!(" at \""))
            .escaped_input(&source.path, Escape::QuotesAndControls)
            .fixed(fixed!("\":"))
            .input(source.line)
            .fixed(fixed!(":"))
            .input(source.column);
    }
    let path = entry.metadata.path.clone();
    let subject = if matches!(entry.content, EntryContent::Component { .. }) {
        WarningSubject::Component(path)
    } else {
        WarningSubject::Entry(path)
    };
    Warning {
        code: "instance-numbered",
        subject,
        message: message
            .fixed(fixed!(" has a numbered id; give the use a "))
            .fixed(hint)
            .fixed(fixed!(" that is unique in its input scope")),
    }
}
