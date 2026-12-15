//! The public reason lint: the OpenAPI document, the REST catalogue, and the
//! reason mentions of the public cloud protocol pages.

use std::path::Path;
use std::sync::Arc;

use serde_json::Value;

use crate::error::{ErrorResultExt, Result};
use crate::policy::environment::{Environment, text};

use super::openapi_client::DOCUMENT;
use super::openapi_reasons::{self, CATALOGUE};
use super::split::public_files;

pub(super) struct OpenapiCheck {
    pub(super) environment: Arc<dyn Environment>,
}

pub(super) trait OpenapiValidator {
    fn check(&self) -> Result<()>;
}

impl OpenapiValidator for OpenapiCheck {
    /// Check the document against the catalogue, then each cloud protocol page
    /// that the public path list names. The private task runner checks the
    /// other pages.
    fn check(&self) -> Result<()> {
        let environment = self.environment.as_ref();
        let document: Value = serde_json::from_slice(&environment.read(Path::new(DOCUMENT))?)
            .context("parse OpenAPI JSON")?;
        let catalogue_text = text(environment, CATALOGUE)?;
        let catalogue = openapi_reasons::catalogue(&catalogue_text)?;
        openapi_reasons::document(&document, &catalogue)?;
        let public = public_files(environment)?;
        for path in environment.files()? {
            if openapi_reasons::is_cloud_page(&path) && public.contains(&path) {
                openapi_reasons::page(&path, &text_at(environment, &path)?, &catalogue)?;
            }
        }
        Ok(())
    }
}

/// Decode one protocol page.
fn text_at(environment: &dyn Environment, path: &Path) -> Result<String> {
    String::from_utf8(environment.read(path)?).context("decode protocol Markdown")
}

#[cfg(test)]
#[path = "_tests_/openapi_scope_tests.rs"]
mod openapi_scope_tests;
