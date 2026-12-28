//! Private directories outside a checkout, in the temporary folders of the host.

use std::fs;

use mokly_platform::private_directory::{Outside, create_outside};

const PREFIX: &str = "mokly-platform-test-";
const NO_ROOT: &str = "could not create a temporary folder outside the checkout";

#[test]
fn a_directory_is_in_the_default_temporary_folder_when_that_is_outside_the_checkout() {
    let folder = tempfile::tempdir().unwrap();
    let checkout = fs::canonicalize(folder.path()).unwrap();
    let Outside { directory, root } = create_outside(&checkout, PREFIX).unwrap();
    assert_eq!(root, tempfile::env::temp_dir());
    assert_eq!(
        directory.path().parent().unwrap(),
        fs::canonicalize(&root).unwrap()
    );
    let name = directory.path().file_name().unwrap().to_str().unwrap();
    assert!(name.starts_with(PREFIX), "{name}");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mode = fs::metadata(directory.path()).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o700);
    }
}

#[test]
fn a_checkout_with_the_default_temporary_folder_gets_no_directory() {
    let checkout = fs::canonicalize(tempfile::env::temp_dir()).unwrap();
    let outside = create_outside(&checkout, PREFIX);
    if cfg!(unix) {
        let Outside { directory, root } = outside.unwrap();
        assert!(!directory.path().starts_with(&checkout));
        assert_eq!(directory.path().parent(), Some(root.as_path()));
    } else {
        assert_eq!(outside.unwrap_err().to_string(), NO_ROOT);
    }
}

#[test]
fn a_checkout_that_holds_each_temporary_folder_is_an_error() {
    let default = fs::canonicalize(tempfile::env::temp_dir()).unwrap();
    let everything = default.ancestors().last().unwrap();
    assert_eq!(
        create_outside(everything, PREFIX).unwrap_err().to_string(),
        NO_ROOT
    );
}
