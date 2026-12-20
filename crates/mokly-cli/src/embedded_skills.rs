//! Agent skills included in this CLI build.

use std::fmt;

use crate::redaction::Computed;

/// One skill from a repository skill folder at build time.
pub struct EmbeddedSkill {
    name: &'static str,
    bytes: &'static [u8],
}

impl EmbeddedSkill {
    /// The folder name used to select this skill and to install it.
    pub fn name(&self) -> &'static str {
        self.name
    }

    /// The exact bytes of the folder's `SKILL.md`.
    pub fn bytes(&self) -> &'static [u8] {
        self.bytes
    }
}

impl fmt::Display for EmbeddedSkill {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.name)
    }
}

/// Display reads the name compiled from a repository folder at build time.
impl Computed for &EmbeddedSkill {}

/// Every skill present at build time, ordered by folder name.
pub const EMBEDDED_SKILLS: &[EmbeddedSkill] =
    include!(concat!(env!("OUT_DIR"), "/embedded_skills.rs"));

#[cfg(test)]
#[path = "_tests_/embedded_skills_tests.rs"]
mod embedded_skills_tests;
