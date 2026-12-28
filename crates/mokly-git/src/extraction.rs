//! Bounded checkout batches preserve independent sources when a filter fails.

use std::fs;

use crate::command::Runner;
use std::path::Path;

use crate::checkout::Checkout;
use crate::disk::Archive;
use crate::error::{Error, IoResult, Result};
use crate::identity::ObjectId;
use crate::repository::{GitRepository, Repository};
use crate::tree::{Entry, Limits};

impl GitRepository {
    /// Extracts the commit's regular files in batches of at most 4,096 files and
    /// 48 MiB; a larger file forms its own batch and streams to disk. Listing
    /// the tree first fetches every missing object in one request. Each batch is
    /// converted, moved into the archive, and released before the next is read,
    /// so memory does not grow with the repository. The converted files of a
    /// batch are in a private directory beside `destination`.
    pub(crate) fn extract_sources(
        &self,
        commit: &ObjectId,
        destination: &Path,
        limits: Limits,
    ) -> Result<()> {
        let entries: Vec<_> = self
            .list(commit, None, limits)?
            .into_iter()
            .filter(|entry| entry.mode.regular())
            .collect();
        let raw_bytes = entries
            .iter()
            .fold(0usize, |total, entry| total.saturating_add(entry.size));
        if raw_bytes > limits.bytes {
            return Err(Error::ByteLimit {
                limit: limits.bytes,
            });
        }
        let mut archive = self.disk.archive(destination)?;
        let scratch = destination.parent().unwrap_or(destination);
        let mut bytes = 0;
        let mut start = 0;
        while start < entries.len() {
            let mut end = start + 1;
            let mut estimate = entries[start].size;
            while end < entries.len()
                && end - start < 4096
                && estimate.saturating_add(entries[end].size) <= 48 * 1024 * 1024
            {
                estimate = estimate.saturating_add(entries[end].size);
                end += 1;
            }
            let batch = &entries[start..end];
            match self.checkout(batch, commit, remaining(limits, bytes), scratch) {
                Ok(checkout) => place_batch(
                    &checkout,
                    batch,
                    archive.as_mut(),
                    &mut bytes,
                    self.runner.as_ref(),
                )?,
                Err(Error::Conversion { .. }) => {
                    for entry in batch {
                        let one = std::slice::from_ref(entry);
                        let left = remaining(limits, bytes);
                        match self.checkout(one, commit, left, scratch) {
                            Ok(checkout) => place_batch(
                                &checkout,
                                one,
                                archive.as_mut(),
                                &mut bytes,
                                self.runner.as_ref(),
                            )?,
                            Err(Error::Conversion { source, .. })
                                if bytes > 0
                                    && matches!(*source, Error::ByteLimit { limit } if limit == left.bytes) =>
                            {
                                return Err(Error::ByteLimit {
                                    limit: limits.bytes,
                                });
                            }
                            Err(error @ Error::Conversion { .. }) => {
                                self.unavailable
                                    .lock()
                                    .unwrap_or_else(|error| error.into_inner())
                                    .insert(
                                        entry.path.to_string(),
                                        format!(
                                            "base resource {} is unavailable: {error}",
                                            entry.path
                                        ),
                                    );
                            }
                            Err(error) => return Err(error),
                        }
                    }
                }
                Err(error) => return Err(error),
            }
            start = end;
        }
        self.runner.checkpoint()?;
        archive.finish()
    }
}

/// The limits of the next conversion, so that its files and the placed files stay
/// within the byte bound of the extraction together.
fn remaining(limits: Limits, placed: usize) -> Limits {
    Limits {
        bytes: limits.bytes.saturating_sub(placed),
        ..limits
    }
}

fn place_batch(
    checkout: &Checkout,
    entries: &[Entry],
    archive: &mut dyn Archive,
    total: &mut usize,
    runner: &dyn Runner,
) -> Result<()> {
    for entry in entries {
        let source = checkout.file(&entry.path)?;
        *total += fs::metadata(&source).git()?.len() as usize;
        runner.checkpoint()?;
        archive.place(&entry.path, &source, entry.mode.executable())?;
    }
    Ok(())
}
