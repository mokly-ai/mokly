//! The configuration, starter screen, ignore rules, and agent block.

use std::path::Path;

use mokly_cli::grammar::ScreenKind;

use super::error::InitError;
use super::manifest_edit::quote;
use super::paths::between;

pub(super) const IGNORE: &str = ".gitignore";
pub(crate) const AGENTS: &str = "AGENTS.md";
pub(crate) const SKILL: &str = "skills/mokly/SKILL.md";
pub(super) const CLAUDE_SKILL: &str = ".claude/skills/mokly/SKILL.md";
pub(super) const AGENT_SKILL: &str = ".agents/skills/mokly/SKILL.md";

const START: &[u8] = b"<!-- mokly:start -->";
const END: &[u8] = b"<!-- mokly:end -->";
const BLOCK: &[u8] = b"<!-- mokly:start -->

## Mokly

This repository keeps its mockups as code with Mokly. Before you add or
change a mockup or the Mokly configuration, read the Mokly skill at
`.agents/skills/mokly/SKILL.md`. After each change, run the `mokly:check`
script and fix every error until it passes.

<!-- mokly:end -->
";

pub(super) fn config(
    directory: &Path,
    installation: &Path,
    root: &Path,
) -> Result<Vec<u8>, InitError> {
    let schema = installation.join("node_modules/@mokly/mokly/config.schema.json");
    let schema = between(&schema, directory)?;
    let schema = if schema.starts_with("../") {
        schema
    } else {
        format!("./{schema}")
    };
    let mut json = format!("{{\n  \"$schema\": {}", quote(&schema));
    if directory != root {
        json.push_str(&format!(
            ",\n  \"repoRoot\": {}",
            quote(&between(root, directory)?)
        ));
    }
    json.push_str("\n}\n");
    Ok(json.into_bytes())
}

pub(super) fn screen(kind: ScreenKind) -> (&'static str, &'static [u8]) {
    match kind {
        ScreenKind::Html => (
            "specs/welcome.screen.html",
            b"---\ntitle: Welcome\n---\n<main>Welcome to Mokly</main>\n",
        ),
        ScreenKind::React => (
            "specs/welcome.mockup.tsx",
            br#"import { createElement } from "react";
import { defineScreen } from "@mokly/mokly";

export default defineScreen({
  title: "Welcome",
  description: "A first screen for this catalogue.",
  relatedDocs: [],
  render: () => createElement("main", null, "Welcome to Mokly"),
});
"#,
        ),
    }
}

pub(super) fn ignore(bytes: &[u8]) -> Vec<u8> {
    let mut result = bytes.to_vec();
    let ending = if bytes.windows(2).any(|pair| pair == b"\r\n") {
        b"\r\n".as_slice()
    } else {
        b"\n"
    };
    for entry in [b"mokly-static/".as_slice(), b".mokly-export-reservations/"] {
        if bytes.split_inclusive(|byte| *byte == b'\n').any(|line| {
            let line = line_text(line);
            line.strip_prefix(b"/").unwrap_or(line) == entry
        }) {
            continue;
        }
        if !result.is_empty() && !result.ends_with(b"\n") {
            result.extend_from_slice(ending);
        }
        result.extend_from_slice(entry);
        result.extend_from_slice(ending);
    }
    result
}

/// Replace the one complete marked block. `None` reports ambiguous markers.
pub(super) fn agents(bytes: &[u8]) -> Option<Vec<u8>> {
    let mut start = None;
    let mut end = None;
    let mut offset = 0;
    for line in bytes.split_inclusive(|byte| *byte == b'\n') {
        match line_text(line) {
            START if start.is_none() && end.is_none() => start = Some(offset),
            END if start.is_some() && end.is_none() => end = Some(offset + line.len()),
            START | END => return None,
            _ => {}
        }
        offset += line.len();
    }
    match (start, end) {
        (Some(start), Some(end)) => Some([&bytes[..start], BLOCK, &bytes[end..]].concat()),
        (None, None) if bytes.is_empty() => Some(BLOCK.to_vec()),
        (None, None) => {
            let newlines: &[u8] = if bytes.ends_with(b"\r\n") {
                b"\r\n"
            } else {
                b"\n"
            };
            let separator = match bytes.strip_suffix(newlines) {
                Some(before) if before.ends_with(b"\n") => Vec::new(),
                Some(_) => newlines.to_vec(),
                None => newlines.repeat(2),
            };
            Some([bytes, &separator, BLOCK].concat())
        }
        _ => None,
    }
}

fn line_text(line: &[u8]) -> &[u8] {
    let line = line.strip_suffix(b"\n").unwrap_or(line);
    line.strip_suffix(b"\r").unwrap_or(line)
}
