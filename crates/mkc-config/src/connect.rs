//! Listener address and admission limit for connect links.

use std::net::{Ipv4Addr, SocketAddr};

use crate::settings::{EnvironmentConfig, Error, Result};

const DEFAULT_LINKS_PER_PROCESS: usize = 14;

/// Settings for the connect listener of one API process.
#[derive(Clone, Copy, Debug)]
pub struct ConnectSettings {
    /// Address to bind for requests from other replicas. Port zero uses a free port.
    pub internal_address: SocketAddr,
    /// Maximum number of admitted link sockets per process.
    pub links_per_process: usize,
}

impl Default for ConnectSettings {
    fn default() -> Self {
        Self {
            internal_address: SocketAddr::from((Ipv4Addr::LOCALHOST, 0)),
            links_per_process: DEFAULT_LINKS_PER_PROCESS,
        }
    }
}

impl EnvironmentConfig {
    /// Load the connect listener settings from the API environment.
    pub(crate) fn connect_settings(&self) -> Result<ConnectSettings> {
        let mut settings = ConnectSettings::default();
        let address_key = "MKC_CONNECT_INTERNAL_ADDRESS";
        if let Some(value) = self.environment.get(address_key) {
            settings.internal_address = match value.parse::<SocketAddr>() {
                Ok(address) if !address.ip().is_unspecified() => address,
                _ => return Err(Error::Invalid(address_key)),
            };
        }
        let cap_key = "MKC_CONNECT_LINKS_PER_PROCESS";
        if let Some(value) = self.environment.get(cap_key) {
            settings.links_per_process = match value.parse::<usize>() {
                Ok(value @ 1..=4096) => value,
                _ => return Err(Error::Invalid(cap_key)),
            };
        }
        Ok(settings)
    }
}

#[cfg(test)]
#[path = "_tests_/connect_tests.rs"]
mod tests;
