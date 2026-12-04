//! Exact path lookup in the isolated catalogue index.

use mkc_domain::ids::PublicationId;
use mkc_publications::error;
use mkc_publications::lifecycle::private_path;
use mkc_store_interface::blob::PublicationFile;

use crate::catalogue::PublishedCatalogue;
use crate::error::{ErrorResultExt, Result};
use crate::routes;

pub(crate) trait FileLookup {
    fn lookup(&self, publication: PublicationId, path: &str) -> Result<Option<PublicationFile>>;
}

impl FileLookup for PublishedCatalogue {
    fn lookup(&self, publication: PublicationId, path: &str) -> Result<Option<PublicationFile>> {
        if private_path(path) || routes::obsolete_path(path) {
            return Ok(None);
        }
        let mut file = None;
        self.transactions
            .run(true, &mut |queries| {
                file = error::ErrorResultExt::context(
                    queries.publication_file(publication, path),
                    "resolve catalogue path",
                )?;
                Ok(())
            })
            .context("read isolated catalogue index")?;
        Ok(file)
    }
}
