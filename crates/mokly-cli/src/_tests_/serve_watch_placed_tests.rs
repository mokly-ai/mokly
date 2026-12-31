//! The two times of a place tell a move apart from the other changes of a folder.

use std::fs;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use mokly_catalogue::working_tree::WorkingTree;

use crate::serve_watch_files::{NativeObservers, Observers};

/// Give the folder at `path` a time from an hour ago.
fn age(path: &Path, files: &NativeObservers) {
    let mut options = fs::File::options();
    #[cfg(unix)]
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_WRITE_ATTRIBUTES: u32 = 0x0100;
        const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
        options
            .access_mode(FILE_WRITE_ATTRIBUTES)
            .custom_flags(FILE_FLAG_BACKUP_SEMANTICS);
    }
    let folder = options.open(path).unwrap();
    let hour = Duration::from_secs(3600);
    folder.set_modified(files.now() - hour).unwrap();
}

#[cfg(unix)]
fn mode(root: &Path) {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(root.join("rules/set"), fs::Permissions::from_mode(0o750)).unwrap();
}

fn beside(root: &Path) {
    fs::write(root.join("rules/other"), "").unwrap();
}

fn replace(root: &Path) {
    fs::rename(root.join("rules/set"), root.join("old")).unwrap();
    fs::rename(root.join("prepared"), root.join("rules/set")).unwrap();
}

/// Windows gives no time of the folder itself, so there another entry beside it looks like a move.
#[test]
fn only_a_move_changes_the_folder_and_the_names_beside_it() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    let files = NativeObservers(Arc::new(WorkingTree));
    let [place, prepared, probe] = ["rules/set", "prepared", "probe"].map(|name| root.join(name));
    fs::create_dir_all(&place).unwrap();
    for (name, change, expected) in [
        #[cfg(unix)]
        ("a new mode", mode as fn(&Path), [true, false]),
        ("another entry", beside as fn(&Path), [cfg!(windows), true]),
        ("a move", replace, [true, true]),
    ] {
        fs::create_dir_all(&prepared).unwrap();
        age(&root.join("rules"), &files);
        let before = files.placed(&place).max(files.placed(&prepared));
        // A file system can keep whole seconds only, so its own clock must move on first.
        while files.touched(&probe) <= before {
            fs::write(&probe, "probe").unwrap();
        }
        change(&root);
        let times = [files.placed(&place), files.renamed(&place)];
        assert_eq!(times.map(|time| time > before), expected, "{name}");
    }
}
