//! Requests of one build that each write the same layout file with other bytes.

#[path = "rewritten_layouts_support.rs"]
mod support;

use support::{MODULE, Project, REMOVER, roots};

#[test]
fn stylesheets_that_write_one_layout_file_compile_two_times() {
    for (case, roots) in [
        ("two roots", &[&["one.css"][..], &["two.css"]][..]),
        ("one root", &[&["one.css", "two.css"]]),
        ("a shared one", &[&["one.css", "two.css"], &["two.css"]]),
    ] {
        let mut project = Project::new(roots, &["one.css", "two.css"]);
        let builds = [(); 4].map(|()| project.build());
        let both = vec!["one.css".to_string(), "two.css".into()];
        assert_eq!(builds, [both.clone(), both, vec![], vec![]], "{case}");
    }
}

#[test]
fn stylesheets_keep_their_results_after_a_bundle_writes_the_layout_file() {
    let writers = [MODULE, "one.css", "two.css"];
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &writers);
    let builds = [(); 4].map(|()| project.build());
    assert_eq!(builds[1], writers);
    assert_eq!(builds[2..], [[MODULE], [MODULE]]);
}

#[test]
fn a_stylesheet_that_only_reads_the_layout_file_compiles_after_each_write() {
    let mut project = Project::new(&[&["reader.css"], &["writer.css"]], &["writer.css"]);
    let builds = [(); 4].map(|()| project.build());
    assert_eq!(
        builds,
        [
            vec!["reader.css", "writer.css"],
            vec!["reader.css", "writer.css"],
            vec!["reader.css"],
            vec![]
        ]
    );
}

#[test]
fn a_save_of_the_layout_file_compiles_each_writer_again() {
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &["one.css", "two.css"]);
    for text in ["layout", "saved", "layout"] {
        project.disk.save(text);
        project.settle();
        project.disk.save(&format!("{text} again"));
        assert_eq!(project.build(), ["one.css", "two.css"], "{text}");
        assert!(project.build().is_empty(), "{text}");
    }
}

#[test]
fn a_save_that_restores_an_earlier_write_compiles_the_writers_before_it_again() {
    let writers = ["one.css", "two.css", "three.css"];
    let mut project = Project::new(&[&["one.css"], &["two.css"], &["three.css"]], &writers);
    assert_eq!(project.build(), writers);
    assert_eq!(project.build(), writers);
    // The six writes each add a space, and the fifth one is the last write of `two.css`.
    project.disk.save("layout     ");
    assert_eq!(project.build(), ["one.css", "three.css"]);
    assert_eq!(project.build(), ["two.css"]);
    assert_eq!(project.build(), [""; 0]);
}

#[test]
fn a_root_compiles_again_when_its_reader_read_the_layout_file_before_its_writer() {
    let reader_first = ["reader.css", "writer.css"];
    let writer_first = ["writer.css", "reader.css"];
    for (root, expected) in [(reader_first, &reader_first[..]), (writer_first, &[])] {
        let mut project = Project::new(&[&root], &["writer.css"]);
        assert_eq!(project.build(), root);
        assert_eq!(project.build(), root);
        project.disk.writers.lock().unwrap().clear();
        assert_eq!(project.build(), expected);
        assert_eq!(project.build(), [""; 0]);
    }
}

#[test]
fn a_removed_layout_file_that_a_person_saves_after_the_start_compiles_its_writers_again() {
    let mut project = Project::new(&[&["one.css"], &[REMOVER]], &["one.css"]);
    let both = ["one.css", REMOVER];
    assert_eq!([project.build(), project.build()], [both, both]);
    project.late_save = Some("saved");
    assert_eq!(project.build(), both);
}

#[test]
fn a_stylesheet_that_no_longer_writes_the_layout_file_compiles_after_a_write() {
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &["one.css", "two.css"]);
    project.settle();
    *project.disk.writers.lock().unwrap() = vec!["two.css", "three.css"];
    project.roots.extend(roots(&[&["plain.css", "one.css"]]));
    assert_eq!(project.build(), ["plain.css", "one.css"]);
    project.roots.extend(roots(&[&["two.css", "three.css"]]));
    assert_eq!(project.build(), ["two.css", "three.css"]);
    // Another root holds the later result of `one.css`.
    project.roots.remove(2);
    assert!(project.build().contains(&"one.css".into()));
}

#[test]
fn a_save_between_two_writes_compiles_the_first_writer_again() {
    let mut project = Project::new(&[&["one.css"], &["two.css"]], &["one.css", "two.css"]);
    project.settle();
    let roots = project.roots.clone();
    project.disk.save("saved");
    project.roots.truncate(1);
    assert_eq!(project.build(), ["one.css"]);
    project.disk.save("saved between");
    project.roots = roots[1..].into();
    assert_eq!(project.build(), ["two.css"]);
    project.roots = roots;
    assert_eq!(project.build(), ["one.css"]);
    assert!(project.build().is_empty());
}
