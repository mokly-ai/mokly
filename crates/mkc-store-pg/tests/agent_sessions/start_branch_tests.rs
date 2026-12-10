//! Start branch search and pagination over Postgres.

use mkc_store_interface::github_refs::Branch;

use super::support::{LINKED, link_repository, run, time};

#[test]
fn the_exact_start_branch_follows_the_default_across_search_pages() {
    run(&mut |queries, fixture| {
        link_repository(queries, fixture.project, "develop")?;
        for (name, minutes) in [
            ("develop", Some(5)),
            ("dev", None),
            ("dev/newest", Some(30)),
            ("feature/dev-tools", Some(20)),
            ("Dev", Some(10)),
            ("dev-undated", None),
            ("unrelated", Some(40)),
        ] {
            queries.save_github_branch(&Branch {
                repository_id: LINKED,
                name: name.into(),
                head_sha: Some("a".repeat(40)),
                updated_at: time(40 * 60),
                committed_at: minutes.map(|minutes| time(minutes * 60)),
            })?;
        }

        let search = Some("dev");
        let expected = [
            "develop",
            "dev",
            "dev/newest",
            "feature/dev-tools",
            "Dev",
            "dev-undated",
        ];
        let rows = queries.start_branches(fixture.project, search, None, 100)?;
        assert_eq!(
            rows.iter().map(|row| row.name.as_str()).collect::<Vec<_>>(),
            expected,
            "all matches in order"
        );

        let mut after = None;
        for name in expected {
            let page = queries.start_branches(fixture.project, search, after.as_ref(), 1)?;
            assert_eq!(
                page.iter().map(|row| row.name.as_str()).collect::<Vec<_>>(),
                [name],
                "page after {:?}",
                after.as_ref().map(|row| row.name.as_str())
            );
            after = page.into_iter().next();
        }
        assert_eq!(
            queries.start_branches(fixture.project, search, after.as_ref(), 1)?,
            []
        );
        Ok(())
    });
}
