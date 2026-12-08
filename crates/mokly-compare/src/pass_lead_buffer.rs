//! Packed head reads waiting for their comparison slots.

use std::collections::{BTreeMap, VecDeque};

/// One packed head read and its retained-memory charge.
pub(crate) struct ChargedLead<T> {
    pub(crate) packed: T,
    pub(crate) bytes: usize,
}

/// Whether a slot can proceed with its head input.
#[derive(Debug, Eq, PartialEq)]
pub(crate) enum LeadInput<T> {
    Loading,
    Available(Option<T>),
}

/// Byte bound of the packed head reads that wait in the lead buffer of a Changes build pass,
/// independent of catalogue size.
pub(crate) const LEAD_BUFFER_BYTES: usize = 256 * 1024 * 1024;

pub(crate) struct LeadBuffer<T> {
    candidates: VecDeque<usize>,
    entries: BTreeMap<usize, Option<ChargedLead<T>>>,
    bound: usize,
    bytes: usize,
    views: usize,
    peak_bytes: usize,
}

impl<T> LeadBuffer<T> {
    pub(crate) fn new(candidates: impl IntoIterator<Item = usize>, bound: usize) -> Self {
        Self {
            candidates: candidates.into_iter().collect(),
            entries: BTreeMap::new(),
            bound,
            bytes: 0,
            views: 0,
            peak_bytes: 0,
        }
    }

    pub(crate) fn admit(&mut self, index: usize) {
        while self.candidates.front().is_some_and(|&next| next <= index) {
            self.candidates.pop_front();
        }
    }

    pub(crate) fn can_claim(&self) -> bool {
        self.bytes < self.bound && !self.candidates.is_empty()
    }

    pub(crate) fn claim(&mut self) -> Option<usize> {
        if !self.can_claim() {
            return None;
        }
        let index = self.candidates.pop_front()?;
        self.entries.insert(index, None);
        self.views += 1;
        Some(index)
    }

    pub(crate) fn complete(&mut self, index: usize, lead: Option<ChargedLead<T>>) {
        if let Some(lead) = lead {
            self.bytes += lead.bytes;
            self.peak_bytes = self.peak_bytes.max(self.bytes);
            self.entries.insert(index, Some(lead));
        } else {
            self.entries.remove(&index);
        }
    }

    pub(crate) fn take(&mut self, index: usize) -> LeadInput<T> {
        if matches!(self.entries.get(&index), Some(None)) {
            return LeadInput::Loading;
        }
        LeadInput::Available(self.entries.remove(&index).flatten().map(|lead| {
            self.bytes -= lead.bytes;
            lead.packed
        }))
    }

    pub(crate) fn counts(&self) -> (usize, usize) {
        (self.views, self.peak_bytes)
    }

    pub(crate) fn drain(&mut self) -> impl Iterator<Item = (usize, T)> + use<T> {
        self.bytes = 0;
        std::mem::take(&mut self.entries)
            .into_iter()
            .filter_map(|(index, lead)| Some((index, lead?.packed)))
    }
}
