//! One bounded diagnostic for each part with views that stay static.

use std::collections::BTreeMap;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::diagnostic::{LIVE_UNAVAILABLE, Warning, WarningSubject};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

pub(crate) enum Reason<'a> {
    RequestFailed(&'a MessageText),
    Failed(&'a str),
    Unsupported(&'a str),
    NodeBuiltin(&'a str),
    MissingPart,
    MissingModule,
    Oversized,
}

#[derive(Default)]
pub(crate) struct Parts(BTreeMap<u32, BTreeMap<Kind, Group>>);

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
    pub(crate) fn add(&mut self, part: u32, reason: Reason<'_>, route: &str) {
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

    pub(crate) fn finish(self, config: &ResolvedConfig) -> Vec<Warning> {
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
