//! One bounded diagnostic for each part with views that stay static.

use std::collections::BTreeMap;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{LIVE_UNAVAILABLE, Warning, WarningSubject};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::live_bundle::LivePartResult;

use crate::live_compile::Outcomes;

/// The browser compile or map outcome that leaves a view static.
pub enum Reason<'a> {
    /// The sidecar request itself failed.
    RequestFailed(&'a MessageText),
    /// The compiler failed this part.
    Failed(&'a str),
    /// No browser compiler supports this part.
    Unsupported(&'a str),
    /// A definition reaches a Node built-in.
    NodeBuiltin(&'a str),
    /// The reply omitted the requested part.
    MissingPart,
    /// The compiler omitted a module without a diagnostic.
    MissingModule,
    /// The saved view data exceeds the map limit.
    Oversized,
}

impl<'a> Reason<'a> {
    /// Why this compile does not supply the requested definition.
    pub fn unavailable(outcomes: &'a Outcomes, part: u32, handle: &str) -> Option<Self> {
        Some(match outcomes {
            Err(error) => Self::RequestFailed(error),
            Ok(parts) => match parts.get(&part) {
                Some(LivePartResult::Compiled {
                    unavailable,
                    modules,
                    ..
                }) => {
                    if let Some(diagnostic) = unavailable.get(handle) {
                        Self::NodeBuiltin(diagnostic)
                    } else if modules.contains_key(handle) {
                        return None;
                    } else {
                        Self::MissingModule
                    }
                }
                Some(LivePartResult::Unsupported { diagnostic, .. }) => {
                    Self::Unsupported(diagnostic)
                }
                Some(LivePartResult::Failed { diagnostic, .. }) => Self::Failed(diagnostic),
                None => Self::MissingPart,
            },
        })
    }
}

/// Collect one bounded diagnostic for each part and cause.
#[derive(Default)]
pub struct Parts(BTreeMap<u32, BTreeMap<Kind, Group>>);

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Kind {
    Failed,
    Unsupported,
    NodeBuiltin,
    MissingModule,
    Oversized,
}

struct Group {
    count: usize,
    routes: Vec<String>,
    diagnostic: MessageText,
}

impl Parts {
    /// Record one static fallback in document route order.
    pub fn add(&mut self, part: u32, reason: Reason<'_>, route: &str) {
        let kind = match reason {
            Reason::RequestFailed(_) | Reason::Failed(_) | Reason::MissingPart => Kind::Failed,
            Reason::Unsupported(_) => Kind::Unsupported,
            Reason::NodeBuiltin(_) => Kind::NodeBuiltin,
            Reason::MissingModule => Kind::MissingModule,
            Reason::Oversized => Kind::Oversized,
        };
        let group = self
            .0
            .entry(part)
            .or_default()
            .entry(kind)
            .or_insert_with(|| Group {
                count: 0,
                routes: Vec::new(),
                diagnostic: match reason {
                    Reason::RequestFailed(diagnostic) => diagnostic.clone(),
                    Reason::Failed(diagnostic)
                    | Reason::Unsupported(diagnostic)
                    | Reason::NodeBuiltin(diagnostic) => MessageText::new().input(diagnostic),
                    Reason::MissingPart => {
                        fixed!("the sidecar gave no result for this part").into()
                    }
                    Reason::MissingModule | Reason::Oversized => MessageText::new(),
                },
            });
        group.count += 1;
        if group.routes.len() < 3 {
            group.routes.push(route.into());
        }
    }

    /// Name each part with the configuration's diagnostic setting syntax.
    pub fn finish(self, config: &ResolvedConfig) -> Vec<Warning> {
        let subject = WarningSubject::Configuration(relative(&config.file, &config.repo_root));
        self.0
            .into_iter()
            .map(|(part, reasons)| {
                let setting = config.part_setting(part as usize, fixed!("live"));
                let mut message = setting.fixed(fixed!(": "));
                for (index, (kind, group)) in reasons.into_iter().enumerate() {
                    if index > 0 {
                        message.push_fixed(fixed!("; "));
                    }
                    message = message.fixed(match kind {
                        Kind::Failed => fixed!("the browser compile failed"),
                        Kind::Unsupported => fixed!("the browser compile is unsupported"),
                        Kind::NodeBuiltin => fixed!("the browser compile reached a Node built-in"),
                        Kind::MissingModule => fixed!("the browser compile gave no module"),
                        Kind::Oversized => fixed!("the live map is too large"),
                    });
                    message = message
                        .fixed(fixed!(", so "))
                        .input(group.count)
                        .fixed(if group.count == 1 {
                            fixed!(" view stays static (")
                        } else {
                            fixed!(" views stay static (")
                        })
                        .input(group.routes.join(", "));
                    if group.count > group.routes.len() {
                        message.push_fixed(fixed!(", ..."));
                    }
                    message.push_fixed(fixed!(")"));
                    if matches!(kind, Kind::Failed | Kind::Unsupported | Kind::NodeBuiltin) {
                        message = message.fixed(fixed!(": ")).append(group.diagnostic);
                    }
                }
                Warning {
                    code: LIVE_UNAVAILABLE,
                    subject: subject.clone(),
                    message,
                }
            })
            .collect()
    }
}
