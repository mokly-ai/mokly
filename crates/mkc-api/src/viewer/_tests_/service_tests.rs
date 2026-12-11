//! Read rollback, incomplete upstream metadata and expiry during artifact IO.

use std::sync::Arc;

use mkc_domain::values::Visibility;
use mkc_file_store_interface::store::FileStoreMock;
use mkc_mokly_contract::index::INDEX_PATH;
use mkc_publications::stored_index::BoundedStoredIndexReader;
use mkc_store_interface::blob::BlobsMock;
use mkc_store_interface::organization::OrganizationsMock;
use mkc_store_interface::project::ProjectsMock;
use mkc_store_interface::store::{Decision, StoreMock, Transaction};
use mkc_store_interface::viewer::ViewerReadsMock;
use unimock::{MockFn, Unimock, matching};

use crate::payload::Payload;
use crate::platform::error::Error;
use crate::viewer::input::{Action, Query, Read};
use crate::viewer::service::{Viewer, ViewerService};

use super::support::{
    INDEX_BYTES, PROJECT, PUBLICATION, file, locations, project, viewer_publication, workspace,
};

#[test]
fn denial_rolls_back_and_never_reads_publication_metadata() {
    let service = ViewerService {
        store: Arc::new(Unimock::new(
            StoreMock::read
                .next_call(matching!(_))
                .answers(&|_, work: &mut dyn Transaction| {
                    let mut queries = Unimock::new(
                        ProjectsMock::project
                            .next_call(matching!(_))
                            .returns(Ok(Some(project(Visibility::Private)))),
                    );
                    assert_eq!(work.run(&mut queries).unwrap(), Decision::Rollback);
                    Ok(())
                })
                .once(),
        )),
        indexes: Arc::new(Unimock::new(())),
        locations: locations(),
    };
    let action = Action {
        project: PROJECT,
        read: Read::Publication(PUBLICATION),
    };
    assert!(matches!(
        service.execute(None.into(), action, Query::parse(action, "").unwrap()),
        Err(Error::NotFound)
    ));
}

#[test]
fn current_only_screen_metadata_is_explicitly_unavailable_until_upstream_release() {
    for read in [Read::Screens(PUBLICATION), Read::Share(PUBLICATION)] {
        let service = ViewerService {
            store: Arc::new(Unimock::new(
                StoreMock::read
                    .next_call(matching!(_))
                    .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                        let mut queries = Unimock::new((
                            ProjectsMock::project
                                .next_call(matching!(_))
                                .returns(Ok(Some(project(Visibility::Public)))),
                            OrganizationsMock::organization
                                .next_call(matching!(_))
                                .returns(Ok(Some(workspace()))),
                            ViewerReadsMock::viewer_publication
                                .next_call(matching!(_, _))
                                .returns(Ok(Some(viewer_publication(false)))),
                        ));
                        assert_eq!(
                            work.run(&mut queries).unwrap(),
                            if matches!(read, Read::Share(_)) {
                                Decision::Rollback
                            } else {
                                Decision::Commit
                            }
                        );
                        Ok(())
                    }))
                    .once(),
            )),
            indexes: Arc::new(Unimock::new(())),
            locations: locations(),
        };
        let action = Action {
            project: PROJECT,
            read,
        };
        let query = Query::parse(
            action,
            if matches!(read, Read::Share(_)) {
                "catalogueScreen=start"
            } else {
                ""
            },
        )
        .unwrap();
        assert!(matches!(
            service.execute(None.into(), action, query),
            Err(Error::OperationUnavailable)
        ));
    }
}

#[test]
fn artifact_reads_recheck_retention_before_returning_screens() {
    let read = |expired: bool, bytes: Option<&[u8]>| {
        let store = Unimock::new((
            StoreMock::read
                .next_call(matching!(_))
                .answers(&|_, work: &mut dyn Transaction| {
                    let mut queries = Unimock::new((
                        ProjectsMock::project
                            .next_call(matching!(_))
                            .returns(Ok(Some(project(Visibility::Public)))),
                        OrganizationsMock::organization
                            .next_call(matching!(_))
                            .returns(Ok(Some(workspace()))),
                        ViewerReadsMock::viewer_publication
                            .next_call(matching!(_, _))
                            .returns(Ok(Some(viewer_publication(true)))),
                        BlobsMock::publication_file
                            .next_call(matching!((_, path) if *path == INDEX_PATH))
                            .returns(Ok(Some(file()))),
                    ));
                    assert_eq!(work.run(&mut queries).unwrap(), Decision::Commit);
                    Ok(())
                })
                .once(),
            StoreMock::read
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                    let mut queries = Unimock::new((
                        ProjectsMock::project
                            .next_call(matching!(_))
                            .returns(Ok(Some(project(Visibility::Public)))),
                        ViewerReadsMock::viewer_publication
                            .next_call(matching!(_, _))
                            .returns(Ok((!expired).then(|| viewer_publication(true)))),
                    ));
                    assert_eq!(
                        work.run(&mut queries).unwrap(),
                        if expired {
                            Decision::Rollback
                        } else {
                            Decision::Commit
                        }
                    );
                    Ok(())
                }))
                .once(),
        ));
        let files = Arc::new(Unimock::new(
            FileStoreMock::get
                .next_call(matching!((key) if *key == &file().key))
                .returns(Ok(bytes.map(<[u8]>::to_vec))),
        ));
        let service = ViewerService {
            store: Arc::new(store),
            indexes: Arc::new(BoundedStoredIndexReader::new(files)),
            locations: locations(),
        };
        let action = Action {
            project: PROJECT,
            read: Read::Screens(PUBLICATION),
        };
        service.execute(
            None.into(),
            action,
            Query::parse(action, "limit=1").unwrap(),
        )
    };
    let Payload::Screens(page) = read(false, Some(INDEX_BYTES)).unwrap().payload else {
        panic!("screens response");
    };
    assert_eq!(page.items.len(), 1);
    assert!(page.next_cursor.is_some());
    assert!(matches!(
        read(true, Some(INDEX_BYTES)),
        Err(Error::NotFound)
    ));
    let older = Some(br#"{"schemaVersion":10}"#.as_slice());
    assert!(matches!(
        read(false, older),
        Err(Error::OperationUnavailable)
    ));
    assert!(matches!(read(true, older), Err(Error::NotFound)));
    for (case, bytes) in [("missing", None), ("corrupt", Some(b"{}".as_slice()))] {
        assert!(
            matches!(read(false, bytes), Err(Error::Internal(_))),
            "retained publication with {case} index"
        );
        assert!(
            matches!(read(true, bytes), Err(Error::NotFound)),
            "expired publication with {case} index"
        );
    }
}
