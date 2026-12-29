//! A real package-manager process that writes without a pause stops at the byte
//! bound of its install, from the free space of the host volume alone. The
//! temporary folder must not be on Btrfs, which reports its free space late.

use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use mokly_compare::commands::{Command, Commands, TimedCommands};
use mokly_compare::error::Error;
use mokly_compare::process::SystemSpawner;
use mokly_compare::storage::SystemStorage;
use mokly_git::control::{Clock, SystemClock, Token};
use mokly_platform::flush::SystemFlush;
use mokly_platform::processes::SystemProcessGroups;

const MEBIBYTE: u64 = 1024 * 1024;
/// More real time than a slow host needs to start the writer.
const GUARD: Duration = Duration::from_secs(60);

/// Waits for the end of the first count, then writes new bytes until it is
/// stopped, but at most 512 MiB, so a missing stop cannot fill the disk of the
/// host. Random bytes keep a compressed volume from hiding the writes.
const WRITER: &str = r#"
const { existsSync, openSync, writeSync } = require('node:fs');
const bytes = require('node:crypto').randomBytes(1024 * 1024);
setInterval(() => {
  if (!existsSync('counted') || existsSync('package.bin')) return;
  const file = openSync('package.bin', 'w');
  for (let count = 0; count < 512; count += 1) writeSync(file, bytes);
}, 5);
"#;

/// Runs 100 times slower than the host, so the count of each second never
/// starts before the guard. The pause after an early count still ends, so
/// another test that writes to the same volume cannot use up the early count.
/// After the guard, the time limit of the install passes before another count.
/// The first pause follows the first count and starts the writer.
struct SlowClock {
    host: SystemClock,
    counted: PathBuf,
}

impl Clock for SlowClock {
    fn now(&self) -> Duration {
        let now = self.host.now();
        if now < GUARD { now / 100 } else { now * 100 }
    }

    fn pause(&self, duration: Duration) {
        fs::write(&self.counted, []).unwrap();
        self.host.pause(duration);
    }
}

#[test]
fn a_fast_writer_stops_at_the_byte_bound_before_the_next_count_is_due() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let cancellation = Arc::new(Token::default());
    let commands: &dyn Commands = &TimedCommands {
        spawner: Arc::new(SystemSpawner {
            groups: Arc::new(SystemProcessGroups),
            clock: Arc::new(SystemClock::default()),
        }),
        clock: Arc::new(SlowClock {
            host: SystemClock::default(),
            counted: root.join("counted"),
        }),
        cancellation: cancellation.clone(),
        storage: Arc::new(SystemStorage {
            root: root.clone(),
            cancellation,
            flush: Arc::new(SystemFlush),
        }),
    };
    let result = commands.run(&Command {
        program: "node".into(),
        args: vec!["-e".into(), WRITER.into()],
        scripts: true,
        directory: root,
        timeout: Duration::from_secs(120),
        byte_limit: Some(4 * MEBIBYTE),
        size_root: None,
        cache: None,
        node: None,
    });
    assert!(
        matches!(result, Err(Error::CacheLimit { limit }) if limit == 4 * MEBIBYTE),
        "{result:?}"
    );
}
