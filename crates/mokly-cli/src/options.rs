//! Pure option normalization and environment fallbacks.

use mokly_catalogue::config_types::{ResolvedConfig, ReviewConfig};
use mokly_login::DEFAULT_RECEIVER;
use mokly_publish::redaction::Secret;
use mokly_publish::settings::{Token, parse_endpoint};

use crate::errors::Failure;
use crate::grammar::{Cli, Publish, SidecarSource, Verb};

/// Environment values read once at the binary composition root.
#[derive(Default)]
pub struct Environment {
    /// MOKLY_SIDECARS override.
    pub sidecars: Option<String>,
    /// MOKLY_SIDECAR_TIMEOUT_MS override, parsed before command work.
    pub sidecar_timeout_ms: Option<String>,
    /// MOKLY_ENDPOINT fallback.
    pub endpoint: Option<String>,
    /// MOKLY_TOKEN fallback.
    pub token: Option<Secret>,
    /// Available core count used only for the default pool size.
    pub cores: usize,
}

/// Normalize defaults and validate environment fallbacks before command work.
pub fn validate(cli: &mut Cli, environment: &Environment) -> Result<(), Failure> {
    let serve = match &mut cli.command {
        Some(Verb::Serve(command)) => Some(&mut command.options),
        None => Some(&mut cli.serve),
        _ => None,
    };
    if let Some(serve) = serve {
        serve.watch = !serve.no_watch;
        serve.port.get_or_insert(4173);
    }
    let common = cli.common_mut();
    common.sidecar_source = if common.sidecars.is_none() && environment.sidecars.is_none() {
        SidecarSource::Default
    } else {
        SidecarSource::Explicit
    };
    let sidecars = match common.sidecars {
        Some(value) => value,
        None => match environment.sidecars.as_deref() {
            Some(value) => match value.parse::<usize>() {
                Ok(value) if value > 0 => value,
                _ => return Err(Failure::SidecarEnvironment),
            },
            None => environment.cores.max(1),
        },
    };
    common.sidecars = Some(sidecars);
    common.sidecar_timeout_ms = match environment.sidecar_timeout_ms.as_deref() {
        None => None,
        Some(value) => match value.parse::<u64>() {
            Ok(value) if value > 0 => Some(value),
            _ => return Err(Failure::SidecarTimeoutEnvironment),
        },
    };
    if let Some(Verb::Publish(publish)) = &mut cli.command {
        validate_publish(publish, environment)?;
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/sidecar_source_tests.rs"]
mod sidecar_source_tests;

/// Apply a one-run CLI override without reading the historical configuration.
pub fn apply_base_install_scripts(config: &mut ResolvedConfig, override_value: Option<bool>) {
    if let Some(value) = override_value {
        config.input.review.get_or_insert(ReviewConfig {
            base: None,
            base_install_scripts: None,
        });
        if let Some(review) = &mut config.input.review {
            review.base_install_scripts = Some(value);
        }
    }
}

fn validate_publish(publish: &mut Publish, environment: &Environment) -> Result<(), Failure> {
    let endpoint = publish
        .endpoint
        .as_deref()
        .or(environment.endpoint.as_deref())
        .unwrap_or(DEFAULT_RECEIVER);
    if endpoint.is_empty() {
        return Err(Failure::EndpointRequired);
    }
    if parse_endpoint(endpoint).is_err() {
        return Err(Failure::EndpointInvalid);
    }
    if let Some(token) = publish.token.as_ref().or(environment.token.as_ref()) {
        if token.is_empty() {
            return Err(Failure::TokenRequired);
        }
        if Token::new(token.clone()).is_err() {
            return Err(Failure::TokenInvalid);
        }
        publish.token = Some(token.clone());
    }
    publish.endpoint = Some(endpoint.to_owned());
    Ok(())
}
