//! The slot of a picture whose call ends while its browser shuts down.

use std::pin::pin;
use std::process::{Child, Command};
use std::sync::mpsc::{Receiver, channel};
use std::sync::{Arc, Mutex};

use mokly_mcp::browser::{BrowserCapture, PictureSlots};
use mokly_platform::error::Result;
use mokly_platform::processes::{
    AttachFailure, ProcessGroup, ProcessGroups, ProcessTree, SystemProcessGroups,
};
use tokio::sync::mpsc::{UnboundedSender, unbounded_channel};

use super::endings::Ending;
use super::fake_browser::{FakeBrowser, request, server};

/// Process groups whose one kill tells `stops` and then waits for `release`.
struct HeldStop {
    stops: UnboundedSender<()>,
    release: Mutex<Option<Receiver<()>>>,
}

/// The guard of the one browser of [`HeldStop`].
struct HeldGroup {
    group: Box<dyn ProcessGroup>,
    stops: UnboundedSender<()>,
    release: Mutex<Receiver<()>>,
}

impl ProcessGroups for HeldStop {
    fn configure(&self, command: &mut Command) -> Result<()> {
        SystemProcessGroups.configure(command)
    }

    fn configure_plain(&self, command: &mut Command) -> Result<()> {
        SystemProcessGroups.configure_plain(command)
    }

    fn attach(&self, child: Child) -> std::result::Result<ProcessTree, AttachFailure> {
        let (child, group) = SystemProcessGroups.attach(child)?.into_parts();
        let held = HeldGroup {
            group,
            stops: self.stops.clone(),
            release: Mutex::new(self.release.lock().unwrap().take().unwrap()),
        };
        Ok(ProcessTree::new(child, Box::new(held)))
    }

    fn kill_unattached(&self, child: &Child) -> Result<()> {
        SystemProcessGroups.kill_unattached(child)
    }
}

impl ProcessGroup for HeldGroup {
    fn terminate(&self) -> Result<()> {
        self.group.terminate()
    }

    fn kill(&self) -> Result<()> {
        let _ = self.stops.send(());
        let _ = self.release.lock().unwrap().recv();
        self.group.kill()
    }
}

#[tokio::test]
async fn a_picture_dropped_while_its_browser_ends_keeps_its_slot_until_the_browser_is_gone() {
    let browser = FakeBrowser::write(Ending::Fails);
    let (stops, mut stopping) = unbounded_channel();
    let (release, released) = channel();
    let groups = HeldStop {
        stops,
        release: Mutex::new(Some(released)),
    };
    let capture = browser.capture_in(server(), Arc::new(groups));
    let slots = PictureSlots::new(1);
    let picture = capture.capture(request(), slots.take().await);
    tokio::select! {
        picture = picture => {
            panic!("the picture ended: {:?}", picture.map_err(|error| error.message()))
        }
        _ = stopping.recv() => {}
    }
    let mut next = pin!(slots.take());
    tokio::select! {
        biased;
        _ = &mut next => panic!("the slot is free before the browser ended"),
        () = std::future::ready(()) => {}
    }
    release.send(()).unwrap();
    let _slot = next.await;
    browser.started().await.expect_gone().await;
}
