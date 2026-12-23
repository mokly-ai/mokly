# Feedback

A signed-in reader sends a message with files to the Mokly team from the
viewer. Mokly emails the message to `feedback@mokly.ai`, with the files as
attachments of the email. This page defines the dialog, the files that a
message takes, the route and the limit. How the server sends the email is in
Postmark template synchronization
(`docs/protocol/cloud/email-postmark-sync.md#feedback`).

## The Dialog

- **Send feedback** in the Account group of the
  [command palette](./viewer-chrome-palette.md#tabs) opens the dialog. The row
  is its only control in the viewer. The dialog is the `feedback` value of
  `panel` in the
  [viewer address](./viewer-address-state.md#panels-settings-and-history). A
  [signed-out reader](./viewer-chrome-account.md#signed-out-readers) has
  neither.
- The dialog has the width and the place of the
  [New branch dialog](./viewer-chrome-new-branch.md), and the bottom sheet of
  every viewer panel on a phone. Its bar holds its title and Close.
- The body holds the chips of the files over the message field, and the foot
  with the clip, the line "Images, .txt, .md or .zip, up to 7 MB in total" and
  Send. On a pointer surface the field takes the focus as the dialog opens.
- Enter sends. Shift+Enter starts a new line. Send is disabled while the
  message is blank or holds more than 10,000 characters, while the dialog
  reads a file, and while a chip shows a refused file.
- After the send, the dialog closes and a toast says "Feedback sent".
- After a refused send, the cause stands over the message, which keeps its
  text and its files, and Send says Try again. The cause of the
  [daily limit](#daily-limit) gives the wait in hours or minutes. The cause
  stays while the reader changes the files.
- A close drops the text and the files. A send that runs goes on, and a toast
  says how it ended.

## Attaching Files

- The clip, "Attach files", opens the file picker of the device for one or
  more files.
- A paste of files or of an image attaches them. A pasted image takes the
  names of the [agent composer](./agent-sessions-attachments.md#the-composer),
  such as `Pasted image.png`. A paste that holds text goes into the field.
- The whole dialog is a drop area. While the reader drags files over the
  window, the drop zone covers the dialog and says "Drop files to attach". A
  drop anywhere in the window attaches the files, so that the browser never
  opens a dropped file in place of the app.
- Each chip gives a thumbnail of a picture or a kind icon, the name, the size
  and Remove, named "Remove {name}".
- A refused file keeps its chip, with the cause in place of the size, and
  holds Send until the reader removes it. Reason: a send that leaves out a
  file with no word is worse than one more tap.
- The dialog says the name and the cause of each refused file to a screen
  reader.

## Allowed Files

The dialog checks each file as the reader attaches it, and the API checks it
again.

| Extension                                | Content                                                               |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` | The signature of PNG, JPEG, GIF or WebP, whichever of the four        |
| `.txt`, `.md`                            | No NUL byte, or a UTF-16 byte order mark at the start                 |
| `.zip`                                   | The signature of a zip archive, which can be an archive with no files |

- The extension ignores case. Every other type is refused. SVG is refused,
  because an SVG file can run a script in the program that opens it.
- An empty file is refused.
- The files of one message hold at most 7,000,000 bytes together. Reason:
  Postmark takes at most 10 MB for a message with its attachments in base64,
  and base64 adds a third.
- A message carries at most 20 files.
- Mokly does not open a zip archive and scans no file. The reader of the email
  treats an attachment as a file from an unknown sender.

## The Route

`POST /v1/feedback` is the operation `sendFeedback`. It needs a user
credential with the scope `account:write`. A session also needs its Origin and
CSRF token. It follows [REST transport](./rest-transport.md), except that its
JSON body can hold 10,000,000 bytes.

| Field         | Value                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| `message`     | The text, 1 to 10,000 characters after the server trims it                           |
| `page`        | The path and the query of the page beneath the dialog, at most 2,048 characters      |
| `attachments` | The files in their order, each with its `name` and its `content` in base64; optional |

- The route answers 204 when the mail provider has taken the message.
- A message, a page or a file that breaks a rule gets `validation-failed`. A
  larger body or files above the total get `payload-too-large`. The message
  above the daily limit gets `rate-limited`. A failed delivery gets
  `internal-error`. A server that has no room for the body now, or that waits
  too long for it, answers `unavailable`.
- The server checks the credential, the Origin, the CSRF token and the scope
  before it reads the body.
- The server cleans each file name: it keeps the last part of a path, removes
  control characters, and shortens a name above 255 bytes in front of its
  extension.
- Decision: one JSON request with the files, rather than an upload for each
  file. Reason: the files are small, and Mokly then keeps none of them.

## Daily Limit

- A user sends at most 30 messages in 24 hours. The 24 hours start with the
  first message. The next message after they end starts them again.
- A message counts once it passes every check, also when its delivery then
  fails. Reason: the server cannot always know whether the provider took it.
- The refusal is 429 `rate-limited`, with the wait in seconds in
  `Retry-After`.

## The Email

- The email goes to `feedback@mokly.ai`. A reply to it goes to the email
  address of the user.
- Its plain text holds the message, the name and the email address of the
  user, and the address of the page. That address names the workspace, the
  project and the branch.
- Mokly stores no copy of the message or its files, and writes neither to a
  log in production. Postmark, the mail provider, keeps the content of a
  delivered email for the retention time of the account, which is 45 days by
  default, as it does for every email of Mokly. The [REST API](./rest-api.md) stores only the count of the
  daily limit.

## Related Docs

- [Viewer chrome: command palette](./viewer-chrome-palette.md)
- [Email](./email.md)
- [Product mockups: viewer](./product-mockups-viewer.md)
