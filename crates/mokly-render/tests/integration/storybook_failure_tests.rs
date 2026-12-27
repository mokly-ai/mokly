//! A failed read of a Storybook main file keeps the lines of its cause.

use mokly_model::message_text::MessagePart;

use super::support::Consumer;

#[test]
fn a_failed_main_file_keeps_the_lines_of_its_cause() {
    let consumer = Consumer::single();
    consumer.replace(
        "mokly.config.json",
        r#""roots": [{ "dir": "specs" }],"#,
        r#""roots": [{}], "storybook": ".storybook","#,
    );
    consumer.write(
        ".storybook/main.ts",
        r#"throw new Error("no preset\n    at the second line");"#,
    );
    let mut config = consumer.config();
    let error = consumer
        .runtime
        .expand_storybook_roots(&mut config)
        .unwrap_err();
    let text = error.text();
    let Some(MessagePart::InputLines(cause)) = text.parts().last() else {
        panic!("the cause is not a text with lines: {text:?}");
    };
    assert!(
        cause.contains("no preset\n    at the second line"),
        "{cause}"
    );
}
