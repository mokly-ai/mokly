//! The names that Node reads from `NODE_OPTIONS`, and the text that replaces them.

use super::{Change, NodeOptions, PreloadKind, is_absolute};

fn read(text: &str) -> NodeOptions {
    NodeOptions::parse(text.to_owned()).unwrap()
}

/// Replace every name with one address, as the base does for a package.
fn replaced(text: &str, address: &str) -> String {
    let options = read(text);
    options.with_changes(&vec![Change::Address(address); options.preloads.len()])
}

#[test]
fn each_form_of_a_preload_gives_its_name_and_keeps_its_option() {
    for (text, kind, name, expected) in [
        ("--import=tsx", PreloadKind::Import, "tsx", "--import=X"),
        ("--import tsx", PreloadKind::Import, "tsx", "--import X"),
        ("--require=a/b", PreloadKind::Require, "a/b", "--require=X"),
        ("-r @a/b", PreloadKind::Require, "@a/b", "-r X"),
        ("--loader tsx", PreloadKind::Loader, "tsx", "--loader X"),
        (
            "--experimental_loader=tsx",
            PreloadKind::Loader,
            "tsx",
            "--experimental_loader=X",
        ),
        ("\"--import=a b\"", PreloadKind::Import, "a b", "--import=X"),
        ("--import=\"a b\"", PreloadKind::Import, "a b", "--import=X"),
        (
            "\"--import\" \"tsx\"",
            PreloadKind::Import,
            "tsx",
            "\"--import\" X",
        ),
        (
            "--require \"a\\\"b\\\\c\"",
            PreloadKind::Require,
            "a\"b\\c",
            "--require X",
        ),
        (
            "--require a\\b",
            PreloadKind::Require,
            "a\\b",
            "--require X",
        ),
        ("--require \\-a", PreloadKind::Require, "-a", "--require X"),
        (
            "--import=./a.mjs",
            PreloadKind::Import,
            "./a.mjs",
            "--import=X",
        ),
        ("--import=é", PreloadKind::Import, "é", "--import=X"),
        (
            "--import \"\" tsx",
            PreloadKind::Import,
            "tsx",
            "--import \"\" X",
        ),
        ("\"\" -r \"\"a\"\"", PreloadKind::Require, "a", "\"\" -r X"),
    ] {
        let options = read(text);
        assert_eq!(options.preloads.len(), 1, "{text}");
        assert_eq!(options.preloads[0].kind, kind, "{text}");
        assert_eq!(options.preloads[0].name, name, "{text}");
        assert_eq!(replaced(text, "X"), expected, "{text}");
    }
}

#[test]
fn a_name_without_an_address_and_every_other_option_keep_their_text() {
    let text =
        " --title \"a  b\" -r one  --import=\"two\" --max-old-space-size=900 -C x --import three ";
    let options = read(text);
    let changes = [
        Change::Address("/1"),
        Change::Keep,
        Change::Address("file:///3"),
    ];
    assert_eq!(
        options.with_changes(&changes),
        " --title \"a  b\" -r /1  --import=\"two\" --max-old-space-size=900 -C x --import file:///3 "
    );
}

#[test]
fn an_address_keeps_its_spaces_quotes_and_windows_separators() {
    for (text, address, expected) in [
        (
            "--require=a",
            r"C:\repo\node_modules\a\i.js",
            r"--require=C:\repo\node_modules\a\i.js",
        ),
        (
            "--require=a",
            r"C:\my repo\a\i.js",
            r#""--require=C:\\my repo\\a\\i.js""#,
        ),
        ("-r a", r"C:\my repo\a\i.js", r#"-r "C:\\my repo\\a\\i.js""#),
        ("-r a", r#"/my "repo"/i.js"#, r#"-r "/my \"repo\"/i.js""#),
        (
            "--import=a",
            "file:///C:/my%20repo/a/i.mjs",
            "--import=file:///C:/my%20repo/a/i.mjs",
        ),
    ] {
        assert_eq!(replaced(text, address), expected);
    }
}

#[test]
fn a_removed_module_takes_its_option_along() {
    for (text, expected) in [
        ("--inspect --import=a -C x", "--inspect  -C x"),
        ("--inspect --import a -C x", "--inspect  -C x"),
        ("\"-r\" \"a b\"", ""),
    ] {
        assert_eq!(read(text).with_changes(&[Change::Remove]), expected);
    }
}

#[test]
fn an_absolute_name_gives_the_same_module_in_each_folder() {
    for (name, expected) in [
        ("/repo/a.cjs", true),
        (r"C:\repo\a.cjs", true),
        ("C:/repo/a.cjs", true),
        (r"\\server\repo\a.cjs", true),
        ("file:///repo/a.mjs", true),
        ("data:text/javascript,1", true),
        ("node:fs", true),
        ("./a.cjs", false),
        ("a", false),
        ("@a/b", false),
    ] {
        assert_eq!(is_absolute(name), expected, "{name}");
    }
}

#[test]
fn only_the_options_that_change_a_lookup_go_to_it() {
    assert_eq!(
        read("--conditions=a -C b --conditions c --preserve-symlinks --no-require-module --no-global-search-paths --inspect --import=x").lookup,
        [
            "--conditions=a",
            "--conditions=b",
            "--conditions=c",
            "--preserve-symlinks",
            "--no-require-module",
            "--no-global-search-paths",
        ]
    );
}

#[test]
fn a_value_that_node_refuses_is_not_read() {
    for text in [
        "--import=\"a",
        "--import=\"a\\",
        "--import",
        "--import \"\"",
        "--require --import=a",
    ] {
        assert!(NodeOptions::parse(text.to_owned()).is_none(), "{text}");
    }
}
