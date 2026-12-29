//! The folders of a picture browser stay out of the checkout that the server works in, and
//! its temporary folder is deleted with its profile where the socket of Chromium fits.

use std::fs;

use tempfile::TempDir;

use super::{FakeBrowser, INDEX, INITIALIZE, exit, request, serving, start};

/// The call of a picture that the fake browser never makes.
const PICTURE: &str = r#"{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"render_entry","arguments":{"path":"guide/start"}}}"#;

#[test]
fn a_temporary_folder_in_the_checkout_gets_no_file_of_a_picture_browser() {
    let folder = TempDir::new().unwrap();
    let root = fs::canonicalize(folder.path()).unwrap();
    let checkout = root.join("checkout");
    // The socket path of Chromium has no room for one more folder below this one.
    let outside = root.join("o".repeat(60));
    let inside = checkout.join("tmp");
    let working = checkout.join("docs/design");
    for folder in [&checkout.join(".git"), &inside, &working, &outside] {
        fs::create_dir_all(folder).unwrap();
    }
    for (temporary, in_checkout) in [(&inside, true), (&outside, false)] {
        let serve = serving(INDEX);
        let browser = FakeBrowser::write();
        let (child, mut input, mut answers) = start(|command| {
            command
                .current_dir(&working)
                .env("TMPDIR", temporary)
                .env("MOKLY_SERVE_ORIGIN", &serve)
                .env("MOKLY_BROWSER", browser.program());
        });
        request(&mut input, &mut answers, INITIALIZE);
        request(&mut input, &mut answers, PICTURE);
        {
            let _closed = (input, answers);
        }
        let (status, stderr) = exit(child);
        assert_eq!(status.code(), Some(0), "{stderr}");
        let folders = browser.folders();
        assert!(!folders.is_empty());
        for [profile, browser_temporary, mac_temporary] in folders {
            assert!(!profile.starts_with(&checkout), "{profile:?}");
            assert!(!profile.exists(), "{profile:?}");
            if in_checkout {
                assert_eq!(browser_temporary, profile.join("tmp"));
            } else {
                assert_eq!(&browser_temporary, temporary);
                assert_eq!(profile.parent(), Some(temporary.as_path()));
            }
            // Chromium on macOS reads this name, not `TMPDIR`.
            let mac = cfg!(target_os = "macos");
            let expected = if mac { browser_temporary } else { "".into() };
            assert_eq!(mac_temporary, expected);
        }
    }
}
