//! Give the static view pass a bounded worker window and ordered consumption.

use std::sync::Arc;

use crate::comparison_stream::{self, ComparisonConsumer};
use crate::error::Result;
use crate::session::Session;
use crate::view_validation::ViewValidation;
use crate::workers::{ComparisonTask, RenderWorkers, ThreadWorkers};

/// Read the available sides of one admitted slot before preparing its comparison.
pub trait ViewPassReads: Send + Sync {
    /// Keep the validated inputs available during this task's preparation.
    fn run(&self, index: usize, task: &dyn ComparisonTask);
}

pub(crate) struct ViewPass {
    pub(crate) validation: Arc<ViewValidation>,
    slot_schedule: Option<SlotSchedule>,
}

struct SlotSchedule {
    reads: Arc<dyn ViewPassReads>,
    workers: ThreadWorkers,
}

impl SlotSchedule {
    fn window(&self) -> usize {
        self.workers.comparison_parallelism().saturating_mul(4)
    }
}

impl ViewPass {
    fn new(
        validation: Arc<ViewValidation>,
        reads: Option<Arc<dyn ViewPassReads>>,
        workers: &dyn RenderWorkers,
    ) -> Result<Self> {
        let slot_schedule = reads
            .map(|reads| -> Result<_> {
                let count = workers.comparison_parallelism().max(1).saturating_mul(2);
                let workers = ThreadWorkers::new(count)?;
                Ok(SlotSchedule { reads, workers })
            })
            .transpose()?;
        Ok(Self {
            validation,
            slot_schedule,
        })
    }

    pub(crate) fn schedule(
        &self,
        workers: &dyn RenderWorkers,
        task: &dyn ComparisonTask,
        consumer: &mut dyn ComparisonConsumer,
    ) {
        if let Some(schedule) = &self.slot_schedule {
            let slot = SlotTask {
                reads: schedule.reads.as_ref(),
                task,
            };
            comparison_stream::parallel(&schedule.workers.pool, schedule.window(), &slot, consumer);
        } else {
            workers.comparison_stream(task, consumer);
        }
    }
}

struct SlotTask<'a> {
    reads: &'a dyn ViewPassReads,
    task: &'a dyn ComparisonTask,
}

impl ComparisonTask for SlotTask<'_> {
    fn run(&self, index: usize) {
        self.reads.run(index, self.task);
    }
}

impl Session {
    /// Use validated inputs in the comparison stream and optionally drive each slot's reads.
    pub fn for_view_pass(
        &self,
        validation: Arc<ViewValidation>,
        reads: Option<Arc<dyn ViewPassReads>>,
    ) -> Result<Self> {
        let pass = ViewPass::new(validation, reads, self.state.workers.as_ref())?;
        Ok(Self {
            state: self.state.clone(),
            view_pass: Some(Arc::new(pass)),
        })
    }

    /// Maximum number of live slots when this session runs the build view pass.
    pub fn view_pass_window(&self) -> Option<usize> {
        self.view_pass
            .as_ref()
            .and_then(|pass| pass.slot_schedule.as_ref())
            .map(SlotSchedule::window)
    }
}

#[cfg(test)]
#[path = "_tests_/view_pass_stream_tests.rs"]
mod view_pass_stream_tests;
