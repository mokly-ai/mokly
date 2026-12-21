# Viewer Chrome: Replies

This is the replies sub-contract of
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-agent-tab): how the
Agent tab's log draws the text of Claude's reply, in a turn and in a
subagent's thread. [Agent sessions: turns](./agent-sessions-turns.md) owns the
events that carry the text.

## The Reply

- The log reads the reply's text as GitHub Markdown and draws it in the log's
  type: headings, paragraphs, bulleted and numbered lists, nested lists, task
  boxes as ☐ and ☑, quotes, code blocks, tables, rules, and strong,
  emphasised, struck and code runs. Reason: Claude writes its replies in
  Markdown, and the marks drawn as text hide what the reply says.
- A single line break in the text breaks the line, as in a chat, rather than
  joining the two lines into one.
- Heading levels 1 and 2 draw a step larger than the text. Deeper levels draw
  at the text's size. Each heading is strong. Reason: the log is a narrow
  column, and a document's heading scale would outweigh the turn around it.
- A name in code type sits in a quiet chip. A code block is a muted box in
  mono type that scrolls sideways rather than wrap its lines. A wide table
  scrolls sideways inside the reply rather than widen the log.
- A link to an `http`, `https` or `mailto` address opens in a new tab. A link
  to any other address draws as its words only. An image draws as its
  alternative text. HTML in the text draws as its text. Reason: the reply
  comes from the sandbox, so the log runs none of its markup.
- A reply that is still streaming draws as far as its text goes: an open code
  fence draws as a code block, and an open mark draws as its text until it
  closes.
