//! Durable one-shot results and publication recovery paths.

use std::path::Path;
use std::time::Duration;

use mokly_catalogue::config::relative;
use mokly_cli::publication::command::BuildReporter;
use mokly_cli::recovery_output;
use mokly_cli::redaction::{Message, SafeText};
use mokly_model::fixed;
use mokly_model::output::artifact::Artifact;
use mokly_publish::accounting::Receipt;
use url::Url;

use crate::one_shot_summary;

use super::Lines;

impl Lines {
    pub(crate) fn built(&self, artifact: &Artifact, root: &Path, elapsed: Duration) {
        self.terminal.stdout(&one_shot_summary::built(
            &self.style,
            &relative(&artifact.directory, root),
            artifact.ownership.files.len() + 1,
            elapsed,
            &self.redactor,
        ));
        self.terminal.stdout(&SafeText::from(fixed!(
            "Deploy this directory at your site's root with your hosting provider.\n"
        )));
    }
    pub(crate) fn published(&self, receipt: &Receipt, elapsed: Duration) {
        self.clear();
        self.terminal.stdout(&one_shot_summary::published(
            &self.style,
            receipt,
            elapsed,
            &self.redactor,
        ));
        if let Some(url) = &receipt.completion.viewer_url
            && let Ok(parsed) = Url::parse(url)
            && !self.redactor.contains_url_host_secret(&parsed)
        {
            let line = Message::new().input(url).fixed(fixed!("\n"));
            self.terminal.stdout(&self.redactor.redact(&line));
        }
    }
}
impl BuildReporter for Lines {
    fn retained_directory(&self, directory: &Path) {
        self.clear();
        let path = recovery_output::path(directory, &self.cwd, &self.redactor);
        self.terminal.stderr(&recovery_output::retained_publication(
            &self.style,
            &path,
            &self.redactor,
        ));
    }

    fn build_directory(&self, directory: &Path) {
        let mut line = SafeText::from(fixed!("Mokly publish build: "));
        line.push(&recovery_output::path(directory, &self.cwd, &self.redactor));
        line.push_fixed(fixed!("\n"));
        self.terminal.stdout(&line);
    }
}
