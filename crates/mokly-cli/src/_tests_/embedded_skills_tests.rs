//! Check the metadata required of every embedded agent skill.

use mokly_catalogue::front_matter_name;

use super::EMBEDDED_SKILLS;

#[test]
fn embedded_skills_have_sorted_names_that_match_their_front_matter() {
    assert!(!EMBEDDED_SKILLS.is_empty(), "embed at least one skill");
    for pair in EMBEDDED_SKILLS.windows(2) {
        assert!(pair[0].name() < pair[1].name(), "{}, {}", pair[0], pair[1]);
    }
    for skill in EMBEDDED_SKILLS {
        let text = str::from_utf8(skill.bytes()).unwrap();
        assert_eq!(
            front_matter_name(text).as_deref(),
            Some(skill.name()),
            "skills/{skill}/SKILL.md"
        );
    }
}
