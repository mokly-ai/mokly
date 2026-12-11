//! Find project addresses the current credential can publish to.

use mkc_auth::project_access::{can_publish, project_role};
use mkc_store_interface::store::Queries;

use crate::payload::{Payload, Reply};
use crate::upload_plan::publication_plan_path;
use crate::views::publish_targets::{PublishTarget, PublishTargetQuery, PublishTargets};

use super::error::{Error, ErrorResultExt, Result};
use super::execution::Execution;

impl Execution<'_> {
    pub(super) fn publish_targets(
        &self,
        queries: &mut dyn Queries,
        query: &PublishTargetQuery,
    ) -> Result<Reply> {
        let mut targets = Vec::new();
        let matches = queries
            .projects_for_publish(&query.repository, &query.config_path)
            .context("find projects for repository and config path")?;
        for project in matches {
            if !self.actor.permits_project(project.id) {
                continue;
            }
            if let Some(user) = self.actor.user_id()
                && !can_publish(project_role(queries, &project, user).context("read publish role")?)
            {
                continue;
            }
            let workspace = queries
                .organization(project.organization_id)
                .context("read publish workspace")?
                .ok_or(Error::NotFound)?;
            if workspace.plan.allows_publication(project.visibility) {
                targets.push(PublishTarget {
                    workspace_slug: workspace.slug,
                    project_slug: project.slug,
                    plan_url: format!(
                        "{}{}",
                        self.api_origin.trim_end_matches('/'),
                        publication_plan_path(project.id)
                    ),
                });
            }
        }
        targets.sort_by(|a, b| {
            (a.workspace_slug.as_str(), a.project_slug.as_str())
                .cmp(&(b.workspace_slug.as_str(), b.project_slug.as_str()))
        });
        Ok(Reply::ok(Payload::PublishTargets(PublishTargets {
            targets,
        })))
    }
}
