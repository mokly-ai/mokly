//! Shared non-disclosing project visibility for platform and viewer reads.

use mkc_auth::identity::Actor;
use mkc_auth::project_access::project_role;
use mkc_domain::ids::ProjectId;
use mkc_domain::values::{Role, Visibility};
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;

use super::error::{Error, ErrorResultExt, Result};

#[unimock::unimock(api = [ProjectAccessMock])]
pub(crate) trait ProjectAccess {
    fn read(&self, queries: &mut dyn Queries, id: ProjectId) -> Result<(Project, Option<Role>)>;
}

pub(crate) struct ProjectReader<'a> {
    pub(crate) actor: &'a Actor,
}

impl ProjectAccess for ProjectReader<'_> {
    fn read(&self, queries: &mut dyn Queries, id: ProjectId) -> Result<(Project, Option<Role>)> {
        if !self.actor.permits_project(id) {
            return Err(Error::NotFound);
        }
        let project = queries
            .project(id)
            .context("project query")?
            .ok_or(Error::NotFound)?;
        let role = match self.actor.user_id() {
            Some(user) => project_role(queries, &project, user).context("read project role")?,
            None => None,
        };
        if role.is_none()
            && project.visibility == Visibility::Private
            && self.actor.owned_project().is_none()
        {
            return Err(Error::NotFound);
        }
        Ok((project, role))
    }
}
