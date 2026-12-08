//! Bounded reqwest transport and rate-limit waiting behind the HTTP trait.

use std::io::Read;
use std::sync::Arc;
use std::time::Duration;

use mkc_github_interface::credentials::{Clock, Sleeper};
use mkc_github_interface::error::{Error, ErrorResultExt, Result};
use mkc_github_interface::http::{Credential, Endpoint, Http, Method, Request, Response};
use reqwest::blocking::{self, Client};
use reqwest::redirect::Policy;
use url::Url;

use crate::response;
use crate::response::ResponseFailure;

/// Factory allowing integration tests to select a local recorded HTTP server.
pub trait HttpFactory {
    /// Build a transport rooted at explicit API and OAuth origins.
    fn build(&self, api_origin: &str, web_origin: &str) -> Result<Arc<dyn Http>>;
}

/// Production reqwest transport factory; callers pass the official origins.
pub struct ReqwestFactory;

/// The reqwest transport rooted at the API and OAuth origins.
pub(crate) struct ReqwestHttp {
    client: Client,
    api: Url,
    web: Url,
}

impl HttpFactory for ReqwestFactory {
    fn build(&self, api_origin: &str, web_origin: &str) -> Result<Arc<dyn Http>> {
        Ok(Arc::new(reqwest_http(api_origin, web_origin)?))
    }
}

/// Build the reqwest transport rooted at `api_origin` and `web_origin`.
pub(crate) fn reqwest_http(api_origin: &str, web_origin: &str) -> Result<ReqwestHttp> {
    Ok(ReqwestHttp {
        client: Client::builder()
            .timeout(Duration::from_secs(30))
            .redirect(Policy::none())
            .user_agent("Mokly-Cloud-GitHub-App")
            .build()
            .context("build GitHub HTTP client")?,
        api: Url::parse(api_origin).context("parse GitHub API origin")?,
        web: Url::parse(web_origin).context("parse GitHub OAuth origin")?,
    })
}

impl ReqwestHttp {
    /// Build the reqwest request of `request` without sending it: the
    /// resolved URL on its configured origin, the headers, the one credential
    /// and the JSON body.
    pub(crate) fn prepare(&self, request: &Request) -> Result<blocking::Request> {
        let (base, path) = match &request.endpoint {
            Endpoint::Api(path) => (&self.api, path.as_str()),
            Endpoint::OAuthToken => (&self.web, "/login/oauth/access_token"),
        };
        let url = base.join(path).context("resolve GitHub endpoint")?;
        if url.origin() != base.origin() || !path.starts_with('/') || path.starts_with("//") {
            return Err(Error::InvalidRequest);
        }
        let method = match request.method {
            Method::Get => reqwest::Method::GET,
            Method::Post => reqwest::Method::POST,
            Method::Patch => reqwest::Method::PATCH,
            Method::Delete => reqwest::Method::DELETE,
        };
        let accept = if request.endpoint == Endpoint::OAuthToken {
            "application/json"
        } else {
            "application/vnd.github+json"
        };
        let mut builder = self
            .client
            .request(method, url)
            .header("Accept", accept)
            .header("X-GitHub-Api-Version", "2022-11-28");
        builder = match &request.credential {
            Some(Credential::Bearer(token)) => builder.bearer_auth(token.expose()),
            Some(Credential::Basic(basic)) => {
                builder.basic_auth(&basic.username, Some(basic.password.expose()))
            }
            None => builder,
        };
        if let Some(body) = &request.body {
            builder = builder
                .header("Content-Type", "application/json")
                .body(body.clone());
        }
        builder.build().context("build GitHub HTTP request")
    }
}

impl Http for ReqwestHttp {
    fn send(&self, request: &Request) -> Result<Response> {
        let prepared = self.prepare(request)?;
        let response = self
            .client
            .execute(prepared)
            .context("send GitHub HTTP request")?;
        let status = response.status().as_u16();
        let headers = response
            .headers()
            .iter()
            .filter_map(|(name, value)| {
                value
                    .to_str()
                    .ok()
                    .map(|value| (name.as_str().to_owned(), value.to_owned()))
            })
            .collect();
        let mut body = Vec::new();
        response
            .take(8 * 1024 * 1024 + 1)
            .read_to_end(&mut body)
            .context("read GitHub response")?;
        if body.len() > 8 * 1024 * 1024 {
            return Err(Error::internal(ResponseFailure::Oversized));
        }
        Ok(Response {
            status,
            headers,
            body,
        })
    }
}

/// Retries one explicit rate-limit rejection, without replaying uncertain writes.
///
/// Every other answer passes through with its status and its body, as the
/// transport gives it, and each caller classifies the status. A caller can
/// then read the body of a refusal, such as GitHub's 422.
pub struct RetryingHttp {
    /// Underlying single-attempt transport.
    pub http: Arc<dyn Http>,
    /// Clock used to interpret GitHub's epoch reset header.
    pub clock: Arc<dyn Clock>,
    /// Wait boundary for a bounded retry.
    pub sleeper: Arc<dyn Sleeper>,
}

impl Http for RetryingHttp {
    fn send(&self, request: &Request) -> Result<Response> {
        for attempt in 0..2 {
            let response = self.http.send(request)?;
            if let Some(retry_after) =
                response::retry_after(&response, self.clock.now().timestamp())
            {
                if attempt == 0 && retry_after <= 60 {
                    self.sleeper.sleep(Duration::from_secs(retry_after));
                    continue;
                }
                return Err(Error::RateLimited { retry_after });
            }
            return Ok(response);
        }
        Err(Error::Unavailable)
    }
}
