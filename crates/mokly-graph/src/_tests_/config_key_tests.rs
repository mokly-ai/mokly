//! Configuration keys include every authored part.

use std::fs;

use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::working_tree::WorkingTree;
use tempfile::TempDir;

use super::resolved;

#[test]
fn editing_the_second_part_renderer_moves_the_configuration_key() {
    let directory = TempDir::new().unwrap();
    let root = directory.path();
    fs::create_dir_all(root.join("first/specs")).unwrap();
    fs::create_dir_all(root.join("second/specs")).unwrap();
    fs::write(root.join("first/renderer.tsx"), "export default {};").unwrap();
    fs::write(root.join("second/renderer.tsx"), "export default {};").unwrap();
    fs::write(root.join("second/other.tsx"), "export default {};").unwrap();
    let config = root.join("mokly.config.json");
    fs::write(
        &config,
        r#"{"parts":[{"dir":"first","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"},{"dir":"second","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"}]}"#,
    )
    .unwrap();
    let loader = Loader {
        tree: std::sync::Arc::new(WorkingTree),
    };
    let before = loader.load(root, None).unwrap();
    let before = resolved(&before, "test");
    fs::write(
        &config,
        r#"{"parts":[{"dir":"first","roots":[{"dir":"specs"}],"renderer":"renderer.tsx"},{"dir":"second","roots":[{"dir":"specs"}],"renderer":"other.tsx"}]}"#,
    )
    .unwrap();
    let after = loader.load(root, None).unwrap();
    let after = resolved(&after, "test");
    assert_ne!(before, after);
}
