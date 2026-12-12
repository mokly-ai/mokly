//! Project identity, additive access, visibility and deletion.

use mkc_domain::validation;
use mkc_domain::values::{Role, Visibility};
use mkc_publications::build_eligibility::BuildEligibility;
use mkc_store_interface::error::Error as StoreError;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;

use crate::action::Action;
use crate::error_data::AgentMinutesSpent;
use crate::payload::{Payload, Reply};
use crate::views::projects::ProjectView;

use super::error::{Error, ErrorResultExt, Result};
use super::execution::Execution;
use super::{policy, projection};

impl Execution<'_> {
    pub(super) fn projects(&self, queries: &mut dyn Queries) -> Result<Reply> {
        match self.action {
            Action::Projects(workspace_id) => {
                let candidates = if let Some(id) = self.actor.owned_project() {
                    vec![
                        queries
                            .project(id)
                            .context("read owned project")?
                            .filter(|project| project.organization_id == *workspace_id)
                            .ok_or(Error::NotFound)?,
                    ]
                } else {
                    self.workspace_role(queries, *workspace_id)?;
                    queries.projects(*workspace_id).context("projects query")?
                };
                let workspace = queries
                    .organization(*workspace_id)
                    .context("workspace query")?
                    .ok_or(Error::NotFound)?;
                let mut projects = Vec::new();
                for project in candidates {
                    if !self.actor.permits_project(project.id) {
                        continue;
                    }
                    let (project, role) = self.project_access(queries, project.id)?;
                    let connected = self.repository_connected(queries, project.id)?;
                    projects.push(projection::project(
                        project,
                        &workspace,
                        role,
                        connected,
                        self.configured(),
                        &self.actor,
                    ));
                }
                Ok(Reply::ok(Payload::Projects(
                    self.page.page(projects, |p| p.id.0),
                )))
            }
            Action::SuggestProjectSlug(..) | Action::ProjectBySlug(..) => {
                Err(Error::OperationUnavailable)
            }
            Action::CreateProject(workspace_id, input) => {
                if !self.actor.unrestricted_projects() {
                    return Err(Error::Forbidden);
                }
                self.create_project(queries, *workspace_id, input)
            }
            Action::Project(id) => {
                let (project, role) = self.project_access(queries, *id)?;
                let workspace = queries
                    .organization(project.organization_id)
                    .context("workspace query")?
                    .ok_or(Error::NotFound)?;
                let view = self.project_detail(queries, project, &workspace, role)?;
                Ok(Reply::ok(Payload::Project(view)))
            }
            Action::UpdateProject(id, input) => {
                let mut project = self.project_admin(queries, *id)?;
                policy::version(input.version, project.version)?;
                if input.visibility == Visibility::Private
                    && project.visibility != Visibility::Private
                {
                    self.entitlements
                        .require_private_projects(queries, project.organization_id)?;
                }
                if input.require_approval {
                    return Err(Error::OperationUnavailable);
                }
                if let Some(enabled) = input.automatic_builds {
                    if enabled
                        && self
                            .access(queries, project.id)
                            .context("check Automatic builds availability")?
                            .is_none()
                    {
                        return Err(Error::BuildsUnavailable);
                    }
                    project.automatic_builds = enabled;
                }
                project.name = validation::name(&input.name).ok_or(Error::InvalidInput)?;
                project.slug = input.slug.clone();
                project.visibility = input.visibility;
                project.require_approval = input.require_approval;
                project.version += 1;
                match queries.save_project(&project) {
                    Ok(()) => {}
                    Err(StoreError::SlugTaken) => {
                        let suggestion = self.project_slug_recovery(
                            queries,
                            project.organization_id,
                            &project.slug,
                        )?;
                        return Err(Error::SlugTaken(suggestion.into_string()));
                    }
                    Err(StoreError::Internal(source)) => {
                        return Err(Error::internal_context(source, "save project query"));
                    }
                }
                let workspace = queries
                    .organization(project.organization_id)
                    .context("workspace query")?
                    .ok_or(Error::NotFound)?;
                let connected = self.repository_connected(queries, project.id)?;
                Ok(Reply::ok(Payload::Project(projection::project(
                    project,
                    &workspace,
                    Some(Role::Admin),
                    connected,
                    self.configured(),
                    &self.actor,
                ))))
            }
            Action::DeleteProject(id, input) => {
                let project = self.project_admin(queries, *id)?;
                policy::version(input.version, project.version)?;
                if input.confirmation_name != project.name {
                    return Err(Error::InvalidInput);
                }
                queries
                    .delete_project(*id)
                    .context("delete project query")?;
                Ok(Reply::empty())
            }
            Action::Account(..)
            | Action::Workspaces
            | Action::SuggestWorkspaceSlug(_)
            | Action::CreateWorkspace(..)
            | Action::Workspace(..)
            | Action::WorkspaceBySlug(..)
            | Action::RenameWorkspace(..)
            | Action::DeleteWorkspace(..)
            | Action::Members(..)
            | Action::Invite(..)
            | Action::UpdateMember(..)
            | Action::RemoveMember(..)
            | Action::Accept(..)
            | Action::Grants(..)
            | Action::CreateGrant(..)
            | Action::UpdateGrant(..)
            | Action::RemoveGrant(..)
            | Action::ApiKeys(..)
            | Action::PublishTargets(..) => Err(Error::OperationUnavailable),
        }
    }

    pub(super) fn project_detail(
        &self,
        queries: &mut dyn Queries,
        project: Project,
        workspace: &Organization,
        role: Option<Role>,
    ) -> Result<ProjectView> {
        let connected = self.repository_connected(queries, project.id)?;
        let mut view = projection::project(
            project,
            workspace,
            role,
            connected,
            self.configured(),
            &self.actor,
        );
        if view.publishing_allowed
            && view.can_start_agents
            && let Some(actor) = self.actor.user_id()
            && queries
                .user_github_identity(actor)
                .context("read project reader's GitHub account")?
                .is_some()
        {
            let pool = self
                .entitlements
                .read_agent_pool(queries, workspace.id, self.now)?;
            view.agent_minutes_spent = AgentMinutesSpent::from_pool(pool);
        }
        Ok(view)
    }
}
