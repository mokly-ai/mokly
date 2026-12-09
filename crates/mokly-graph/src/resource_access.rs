//! Confined reads of public resource routes for comparison and static capture.

use mokly_model::fixed;
use mokly_model::material::digest;
use mokly_model::message_text::MessageText;
use mokly_source_interface::error::SourceError;

use crate::closure::GeneratedResources;
use crate::error::{GraphError, Result, invalid};
use crate::public_denial::PublicDenial;
use crate::session::Session;
use crate::types::RenderGeneration;

impl Session {
    pub(crate) fn digest_resource(&self, route: &str) -> Result<Option<String>> {
        if let Some(generated) = route.strip_prefix("static/mokly-generated/") {
            if let Some(asset) = self
                .state
                .resources
                .get(generated)
                .and_then(|plan| plan.asset.as_ref())
            {
                return Ok(Some(asset.digest.clone()));
            }
            return Ok(self.read_resource(route)?.as_deref().map(digest));
        }
        let path = route
            .strip_prefix("static/")
            .ok_or_else(|| invalid(route, fixed!("resource is outside the static namespace")))?;
        let file = match self.state.policy.check(path) {
            Ok(file) => file,
            Err(PublicDenial::Missing) => return Ok(None),
            Err(reason) => return Err(protected(route, &reason)),
        };
        match self.state.tree.digest(&file.absolute) {
            Ok(hash) => Ok(Some(hash)),
            Err(SourceError::Unavailable { message, .. }) => Err(unavailable(route, message)),
            Err(source) if source.is_vanished() => Ok(None),
            Err(source) => Err(invalid(
                route,
                MessageText::from(fixed!("resource "))
                    .input(route)
                    .fixed(fixed!(" could not be hashed: "))
                    .input(source),
            )),
        }
    }

    pub(crate) fn read_resource(&self, route: &str) -> Result<Option<Vec<u8>>> {
        if let Some(generated) = route.strip_prefix("static/mokly-generated/") {
            if self.state.plans.contains_key(generated) {
                return Ok(Some(self.render(generated)?.bytes.clone()));
            }
            return self.resource(generated);
        }
        let Some(path) = route.strip_prefix("static/") else {
            return Err(invalid(
                route,
                fixed!("resource is outside the static namespace"),
            ));
        };
        let file = match self.state.policy.check(path) {
            Ok(file) => file,
            Err(PublicDenial::Missing) => return Ok(None),
            Err(reason) => return Err(protected(route, &reason)),
        };
        match self.state.tree.read_public(&file.absolute) {
            Ok(bytes) => Ok(Some(bytes)),
            Err(SourceError::Unavailable { message, .. }) => Err(unavailable(route, message)),
            Err(source) if source.is_vanished() => Ok(None),
            Err(source) => Err(invalid(
                route,
                MessageText::from(fixed!("resource "))
                    .input(route)
                    .fixed(fixed!(" could not be read: "))
                    .input(source),
            )),
        }
    }
}

/// A resource that the public-file policy denies: the route is input, and the
/// cause keeps its own parts.
fn protected(route: &str, reason: &PublicDenial) -> GraphError {
    invalid(
        route,
        MessageText::from(fixed!("protected target "))
            .input(route)
            .fixed(fixed!(": "))
            .append(reason.reason()),
    )
}

/// A resource that the source tree could not convert: its text is input.
fn unavailable(route: &str, message: String) -> GraphError {
    GraphError::ResourceUnavailable {
        route: route.into(),
        message: MessageText::new().input(message),
    }
}
