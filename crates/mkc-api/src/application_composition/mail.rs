//! Compose the mail delivery adapter for the API.

use std::sync::Arc;

use mkc_config::settings::Mail;
use mkc_email_interface::mail::Mailer;
use mkc_email_postmark::delivery::{LogMailer, PostmarkMailer};
use mkc_email_postmark::transport::{PostmarkHttpFactory, TransportFactory};

use crate::error::{ApiErrorResultExt, Result};

pub(super) fn compose(setting: &Mail) -> Result<Arc<dyn Mailer>> {
    Ok(match setting {
        Mail::Log => Arc::new(LogMailer),
        Mail::Postmark {
            from,
            token,
            site_origin,
        } => Arc::new(PostmarkMailer {
            from: from.clone(),
            site_origin: site_origin.clone(),
            transport: PostmarkHttpFactory
                .build(
                    "https://api.postmarkapp.com/email/withTemplate".to_owned(),
                    token.clone(),
                )
                .context("initialize Postmark transport")?,
        }),
    })
}
