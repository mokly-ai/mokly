//! OAuth metadata and bounded, redirect-free HTTP requests.

use std::time::Duration;

use async_trait::async_trait;
use reqwest::{Certificate, Client, redirect, retry};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use url::{Url, form_urlencoded};

use crate::receiver::endpoint_url;
use crate::{Error, Operation, Receiver, Refusal, Result};

const RESPONSE_LIMIT: usize = 1024 * 1024;

pub(crate) struct Metadata {
    pub(crate) authorization: Url,
    pub(crate) token: Url,
    pub(crate) revocation: Url,
}

#[derive(Deserialize)]
struct DiscoveryBody {
    issuer: String,
    authorization_endpoint: String,
    token_endpoint: String,
    revocation_endpoint: String,
}

#[derive(Deserialize)]
struct ErrorBody {
    error: Refusal,
}

pub(crate) async fn discover(http: &dyn Http, receiver: &Receiver) -> Result<Metadata> {
    let response = http
        .send(Operation::Discovery, &receiver.discovery(), None)
        .await?;
    let body: DiscoveryBody = response.json(Operation::Discovery)?;
    if body.issuer != receiver.origin() {
        return Err(Error::Issuer);
    }
    let invalid = Error::Response(Operation::Discovery);
    let Some(authorization) = endpoint_url(&body.authorization_endpoint) else {
        return Err(invalid);
    };
    let Some(token) = endpoint_url(&body.token_endpoint) else {
        return Err(invalid);
    };
    let Some(revocation) = endpoint_url(&body.revocation_endpoint) else {
        return Err(invalid);
    };
    Ok(Metadata {
        authorization,
        token,
        revocation,
    })
}

pub(crate) struct Response(Vec<u8>);

impl Response {
    pub(crate) fn json<T: DeserializeOwned>(&self, operation: Operation) -> Result<T> {
        match serde_json::from_slice(&self.0) {
            Ok(body) => Ok(body),
            Err(_) => Err(Error::Response(operation)),
        }
    }
}

#[async_trait]
pub(crate) trait Http: Send + Sync {
    async fn send(
        &self,
        operation: Operation,
        url: &Url,
        form: Option<&[(&str, &str)]>,
    ) -> Result<Response>;
}

pub(crate) struct ReqwestHttp(Client);

impl ReqwestHttp {
    pub(crate) fn new() -> Result<Self> {
        let roots = webpki_root_certs::TLS_SERVER_ROOT_CERTS
            .iter()
            .map(|root| Certificate::from_der(root.as_ref()))
            .collect::<std::result::Result<Vec<_>, _>>();
        let Ok(roots) = roots else {
            return Err(Error::Transport(Operation::Discovery));
        };
        let client = Client::builder()
            .tls_certs_merge(roots)
            .redirect(redirect::Policy::none())
            .retry(retry::never())
            .referer(false)
            .timeout(Duration::from_secs(120))
            .build();
        match client {
            Ok(client) => Ok(Self(client)),
            Err(_) => Err(Error::Transport(Operation::Discovery)),
        }
    }
}

#[async_trait]
impl Http for ReqwestHttp {
    async fn send(
        &self,
        operation: Operation,
        url: &Url,
        form: Option<&[(&str, &str)]>,
    ) -> Result<Response> {
        let request = match form {
            Some(fields) => {
                let mut form = form_urlencoded::Serializer::new(String::new());
                form.extend_pairs(fields.iter().copied());
                self.0
                    .post(url.clone())
                    .header("content-type", "application/x-www-form-urlencoded")
                    .body(form.finish())
            }
            None => self.0.get(url.clone()),
        };
        let Ok(mut response) = request.header("accept", "application/json").send().await else {
            return Err(Error::Transport(operation));
        };
        let status = response.status();
        if status.is_success() && operation == Operation::Revoke {
            return Ok(Response(Vec::new()));
        }
        if !status.is_success() {
            let fallback = Error::Http {
                operation,
                status: status.as_u16(),
            };
            if operation == Operation::Discovery {
                return Err(fallback);
            }
            let Ok(bytes) = read_body(&mut response, operation).await else {
                return Err(fallback);
            };
            return match serde_json::from_slice::<ErrorBody>(&bytes) {
                Ok(body) => Err(Error::Refused {
                    operation,
                    reason: body.error,
                }),
                Err(_) => Err(fallback),
            };
        }
        read_body(&mut response, operation).await.map(Response)
    }
}

async fn read_body(response: &mut reqwest::Response, operation: Operation) -> Result<Vec<u8>> {
    let mut bytes = Vec::new();
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) if chunk.len() <= RESPONSE_LIMIT.saturating_sub(bytes.len()) => {
                bytes.extend_from_slice(&chunk);
            }
            Ok(Some(_)) => return Err(Error::Response(operation)),
            Ok(None) => return Ok(bytes),
            Err(_) => return Err(Error::Transport(operation)),
        }
    }
}
