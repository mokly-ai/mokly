//! Form decoding and required fields for the public OAuth endpoints.

use std::borrow::Cow;
use std::collections::HashMap;

use mkc_auth::oauth::Grant;
use url::form_urlencoded;

use crate::views::oauth::OAuthErrorCode;

pub(crate) const FORM_CONTENT_TYPE: &str = "application/x-www-form-urlencoded";

pub(crate) struct OAuthForm<'a> {
    fields: HashMap<Cow<'a, str>, Cow<'a, str>>,
}

impl<'a> OAuthForm<'a> {
    pub(crate) fn decode(bytes: &'a [u8]) -> Result<Self, OAuthErrorCode> {
        if bytes.split(|byte| *byte == b'%').skip(1).any(|escape| {
            escape
                .get(..2)
                .is_none_or(|digits| !digits.iter().all(u8::is_ascii_hexdigit))
        }) {
            return Err(OAuthErrorCode::InvalidRequest);
        }
        let mut fields = HashMap::new();
        for (name, value) in form_urlencoded::parse(bytes) {
            if fields.insert(name, value).is_some() {
                return Err(OAuthErrorCode::InvalidRequest);
            }
        }
        Ok(Self { fields })
    }

    pub(crate) fn required(&self, name: &str) -> Result<&str, OAuthErrorCode> {
        self.fields
            .get(name)
            .map(Cow::as_ref)
            .filter(|value| !value.is_empty())
            .ok_or(OAuthErrorCode::InvalidRequest)
    }

    pub(crate) fn grant(&self) -> Result<Grant<'_>, OAuthErrorCode> {
        match self.required("grant_type")? {
            "authorization_code" => Ok(Grant::Code {
                code: self.required("code")?,
                redirect_uri: self.required("redirect_uri")?,
                code_verifier: self.required("code_verifier")?,
            }),
            "refresh_token" => Ok(Grant::Refresh(self.required("refresh_token")?)),
            _ => Ok(Grant::Unsupported),
        }
    }
}
