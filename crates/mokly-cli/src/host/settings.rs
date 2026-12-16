//! Validate the required options of the Host command.

use std::path::PathBuf;

use mokly_model::host_origin::HostOrigin;

use crate::errors::Failure;
use crate::grammar::Host;

/// Checked arguments for one local host.
#[derive(Debug)]
pub struct Settings {
    /// Origin that serve admits.
    pub(super) host_origin: HostOrigin,
    /// Absolute path to the local state folder.
    pub(super) state: PathBuf,
}

impl Settings {
    /// Check required options before the command reads the configuration.
    pub fn new(options: &Host) -> Result<Self, Failure> {
        let host_origin = options
            .host_origin
            .clone()
            .ok_or(Failure::HostOriginRequired)?;
        let state = options.state.as_ref().ok_or(Failure::HostStateRequired)?;
        let state = PathBuf::from(state);
        if !state.is_absolute() {
            return Err(Failure::HostStateAbsolute);
        }
        Ok(Self { host_origin, state })
    }
}
