//! Check the exchange inputs before loading the checkout.

use std::ffi::OsStr;

use mokly_link::wire::exchange::{ConnectCode, ExchangeEndpoint};
use rustix::system::uname;

use crate::errors::Failure;
use crate::grammar::Connect;

const LABEL_BYTES: usize = 100;

/// The exchange URL of Mokly Cloud, used when no option or variable names one.
const DEFAULT_ENDPOINT: &str = "https://api.mokly.ai/v1/connect/exchange";

/// Validated inputs supplied by the user and the local machine.
#[derive(Debug)]
pub struct Settings {
    /// The exact URL to which the command posts the exchange.
    pub endpoint: ExchangeEndpoint,
    /// The one-use code kept in memory.
    pub code: ConnectCode,
    /// The label after control removal and UTF-8 truncation.
    pub label: String,
}

/// Read the machine name when the user gives no label.
#[cfg_attr(test, unimock::unimock(api = HostNameMock))]
pub trait HostName {
    /// The host name as UTF-8, if available.
    fn read(&self) -> Option<String>;
}

/// Read the host name from the operating system.
pub struct SystemHostName;

impl HostName for SystemHostName {
    fn read(&self) -> Option<String> {
        uname().nodename().to_str().ok().map(str::to_owned)
    }
}

impl Settings {
    /// Apply option precedence and check values in the order the command uses.
    ///
    /// The endpoint variable stays raw, so that a value that is not Unicode
    /// fails and never selects the default host.
    pub fn new(
        options: &Connect,
        endpoint_env: Option<&OsStr>,
        code_env: Option<&str>,
        host: &dyn HostName,
    ) -> Result<Self, Failure> {
        let endpoint = match (options.endpoint.as_deref(), endpoint_env) {
            (Some(option), _) => option,
            (None, Some(variable)) => variable.to_str().ok_or(Failure::ConnectEndpointInvalid)?,
            (None, None) => DEFAULT_ENDPOINT,
        };
        if endpoint.is_empty() {
            return Err(Failure::ConnectEndpointEmpty);
        }
        let Ok(endpoint) = ExchangeEndpoint::new(endpoint) else {
            return Err(Failure::ConnectEndpointInvalid);
        };
        let code = options
            .code
            .as_ref()
            .map(|secret| secret.expose())
            .or(code_env)
            .filter(|value| !value.is_empty())
            .ok_or(Failure::ConnectCodeRequired)?;
        let Ok(code) = ConnectCode::new(code) else {
            return Err(Failure::ConnectCodeInvalid);
        };
        let name = match &options.name {
            Some(name) => name.clone(),
            None => host.read().ok_or(Failure::ConnectHostName)?,
        };
        let mut label: String = name
            .chars()
            .filter(|character| !character.is_control())
            .collect();
        label.truncate(label.floor_char_boundary(LABEL_BYTES));
        if label.is_empty() {
            return Err(Failure::ConnectNameInvalid);
        }
        Ok(Self {
            endpoint,
            code,
            label,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/settings_tests.rs"]
mod settings_tests;
