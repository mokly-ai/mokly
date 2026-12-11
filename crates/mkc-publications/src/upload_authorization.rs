//! Digest-only upload credentials and transaction-local authorization results.

use chrono::{DateTime, Utc};
use mkc_auth::oauth_access::AccessTokenDigest;
use mkc_auth::scopes::Scope;
use mkc_domain::ids::{ProjectId, PublicationId, TokenId};
use mkc_store_interface::build::Build;
use mkc_store_interface::build_clock::BuildClock;
use mkc_store_interface::build_grant::BuildUploadGrant;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;
use sha2::{Digest, Sha256};

use crate::build_upload::BuildAuthorization;
use crate::error::{Error, ErrorResultExt, Result};
use crate::ingest::{PublicationIngest, UploadAuthorization};

/// A digest whose variant selects the persistent credential authority.
#[derive(Clone)]
pub(crate) enum Credential {
    Key(TokenId),
    OAuth(AccessTokenDigest),
    Build([u8; 32]),
}

impl Credential {
    pub(crate) fn build(bearer: &str) -> Result<Self> {
        let secret = bearer.strip_prefix("mkb_").ok_or(Error::Unauthorized)?;
        if secret.len() != 64
            || !secret
                .bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
        {
            return Err(Error::Unauthorized);
        }
        Ok(Self::Build(Sha256::digest(bearer.as_bytes()).into()))
    }
}

/// Fresh database state for this transaction; never reused to authorize a request.
pub(crate) struct AuthorizedUpload {
    pub(crate) project: Project,
    pub(crate) key: Option<TokenId>,
    pub(crate) build: Option<(BuildUploadGrant, Build)>,
}

pub(crate) trait UploadPolicy {
    fn authenticate(
        &self,
        project: ProjectId,
        credential: Credential,
        completion: Option<PublicationId>,
    ) -> Result<UploadAuthorization>;
    fn check(
        &self,
        queries: &mut dyn Queries,
        authorization: &UploadAuthorization,
        completion: Option<PublicationId>,
        at: DateTime<Utc>,
        read_only: bool,
    ) -> Result<AuthorizedUpload>;
}

impl UploadPolicy for PublicationIngest {
    fn authenticate(
        &self,
        project: ProjectId,
        credential: Credential,
        completion: Option<PublicationId>,
    ) -> Result<UploadAuthorization> {
        let at = self.runtime.now();
        let mut authorization = None;
        self.transactions.run(true, &mut |queries| {
            let authorized =
                self.check_credential(queries, project, &credential, completion, at, true)?;
            let organization = queries
                .organization(authorized.project.organization_id)
                .context("read bearer organization slug")?
                .ok_or(Error::Unauthorized)?;
            authorization = Some(UploadAuthorization {
                project,
                credential: credential.clone(),
                organization_slug: organization.slug,
                project_slug: authorized.project.slug,
                build_id: authorized.build.map(|(_, build)| build.id),
            });
            Ok(())
        })?;
        authorization.ok_or(Error::Unauthorized)
    }

    fn check(
        &self,
        queries: &mut dyn Queries,
        authorization: &UploadAuthorization,
        completion: Option<PublicationId>,
        at: DateTime<Utc>,
        read_only: bool,
    ) -> Result<AuthorizedUpload> {
        self.check_credential(
            queries,
            authorization.project,
            &authorization.credential,
            completion,
            at,
            read_only,
        )
    }
}

impl PublicationIngest {
    fn check_credential(
        &self,
        queries: &mut dyn Queries,
        project: ProjectId,
        credential: &Credential,
        completion: Option<PublicationId>,
        at: DateTime<Utc>,
        read_only: bool,
    ) -> Result<AuthorizedUpload> {
        let (project, key) = match credential {
            Credential::Key(key) => (self.policy.api_key(queries, project, *key, at)?, Some(*key)),
            Credential::OAuth(access) => {
                let clock = || if read_only { at } else { self.runtime.now() };
                let login = access
                    .active_login(queries, read_only, &clock)
                    .context("resolve publishing OAuth token")?
                    .ok_or(Error::Unauthorized)?;
                if !login.scopes.contains(Scope::Publish) {
                    return Err(Error::Forbidden);
                }
                (
                    self.policy
                        .publish_as_user(queries, project, login.user_id)?,
                    None,
                )
            }
            Credential::Build(digest) => {
                return self.check_build(queries, project, digest, completion, at);
            }
        };
        Ok(AuthorizedUpload {
            project,
            key,
            build: None,
        })
    }
}

/// Credential writes that belong to the caller's publication transaction.
pub(crate) trait UploadCommit {
    fn touch_key(&self, queries: &mut dyn Queries, at: DateTime<Utc>) -> Result<()>;
    fn consume(
        &self,
        queries: &mut dyn Queries,
        publication: PublicationId,
        clock: &dyn BuildClock,
    ) -> Result<()>;
}

impl UploadCommit for AuthorizedUpload {
    fn touch_key(&self, queries: &mut dyn Queries, at: DateTime<Utc>) -> Result<()> {
        if let Some(key) = self.key {
            queries
                .touch_api_key(key, at, at)
                .context("touch successfully used publishing key")?;
        }
        Ok(())
    }

    /// Consume only here, in the caller's publication-ready transaction.
    fn consume(
        &self,
        queries: &mut dyn Queries,
        publication: PublicationId,
        clock: &dyn BuildClock,
    ) -> Result<()> {
        if let Some((grant, _)) = &self.build
            && grant.consumed_at.is_none()
            && !queries
                .consume_build_grant(grant.id, publication, clock)
                .context("consume ready build upload grant")?
        {
            return Err(Error::Unauthorized);
        }
        Ok(())
    }
}
