# Agent Sessions: Attachments

Status: Not built yet. The private plan Message attachments (`plans/message-attachments.md` of `mokly-ai/mokly-cloud`) builds this page: the API contract in Milestone 5 (`plans/message-attachments.md#milestone-5-public-api-contract`), the routes and the retention in Milestone 9 (`plans/message-attachments.md#milestone-9-attachment-storage-and-routes`), the attachments of a message in Milestone 10 (`plans/message-attachments.md#milestone-10-attachments-on-messages`), the delivery in Milestone 11 (`plans/message-attachments.md#milestone-11-delivery-to-the-runner`) and Milestone 17 (`plans/message-attachments.md#milestone-17-branch-template-release`), the composer in Milestone 13 (`plans/message-attachments.md#milestone-13-the-composer`), the chips of the log in Milestone 14 (`plans/message-attachments.md#milestone-14-chips-in-the-log`), and the New branch dialog in Milestone 15 (`plans/message-attachments.md#milestone-15-the-new-branch-dialog`).

This is the attachments sub-contract of [Agent sessions](./agent-sessions.md).
An attachment is a file that the starter of a session attaches to a message.
This page owns who attaches, the attachments of the composer, the upload route
and the read route, the `attachments` of the message bodies and of the
`message` event, the delivery of each attachment to the agent, the chips of
the log, and the retention.
[Agent sessions: routes](./agent-sessions-routes.md) owns the starts and the
message route. [Agent sessions: turns](./agent-sessions-turns.md) owns the
turns that take a message.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the rest of the
composer and of the log.

## Scope

- A message can carry attachments of any type. Decision: any file, rather
  than images only, because a member also gives the agent logs, traces and
  PDFs.
- The agent gets each attachment as a file in its sandbox, and reads it with
  its own tools. Decision: a file in the sandbox, rather than image input
  straight to the model, a commit of each file to the agent branch, or a
  signed link that the agent downloads. Image input gives the agent no file.
  A commit keeps each file in the Git history and in the pull request. A
  signed link puts a bearer link into the model context.
- An attachment holds at most 64 MB, that is 64,000,000 bytes. The product
  shows sizes in decimal units, KB and MB, as most file pickers do. Decision:
  64 MB in decimal units, rather than 64 MiB, so that "Larger than 64 MB"
  states the real limit.
- A message still needs text, as the
  [text rule](./agent-sessions-routes.md) of the routes says. Send stays
  disabled while the field is blank, also with attachments. Reason: a session
  title comes from the text.
- A message has no cap on the count or the total size of its attachments. The
  16 KiB body limit of the message routes bounds the list of IDs. Decision: no
  cap, rather than a count cap, because a cap is a new refusal.

## Who Attaches

- Only the starter attaches: in the composer of the starter's own session or
  draft tab, and in the New branch dialog. Reason: only the starter sends.
- Every reader of the log sees the attachments of each message, as
  [The Log](#the-log) says.

## The Composer

These rules hold for the composer of the Agent tab and for the field of the
New branch dialog. In the dialog, Create takes the place of Send.

- The clip, "Attach files", opens the file picker of the device for one or
  more files. The web file picker works in browsers and in the desktop app. A
  host for iOS or Android must give its web view a file picker.
- A paste of files or of an image attaches them. A drop of files on the
  composer attaches them. While the reader drags files over the composer, the
  drop zone covers the field and the foot, and says "Drop files to attach".
- A paste of text with 2,000 characters or more, or with 40 lines or more,
  becomes the attachment `Pasted text.txt`. A shorter paste goes into the
  field. A pasted image becomes `Pasted image` with the extension of its type,
  such as `Pasted image.png`.
- The next paste of the same kind in the same message becomes
  `Pasted text 2.txt` or `Pasted image 2.png`, and so on. Reason: numbered
  names keep the chips apart.
- The chips stand over the field, in the order of attaching, as a list named
  "Attachments". Each chip gives a thumbnail or a kind icon, the name, the
  size and Remove, named "Remove {name}". A chip of the composer opens
  nothing.
- The composer draws a thumbnail only for a file whose first bytes give PNG,
  JPEG, GIF or WebP. Reason: the name and the type that the device gives can
  be wrong.
- Each attachment uploads as soon as it is attached, while the member types.
  While it uploads, a ring over its tile shows the progress, named
  "Uploading".
- After a failed upload, the chip says "Upload failed" in place of the size,
  with Try again, named "Upload {name} again", and Remove. Try again uploads
  the file again.
- The composer refuses a file above 64 MB before any upload. Its chip says
  "Larger than 64 MB" in place of the size, with Remove only.
- Send waits, disabled, while an upload of the message runs, and while a chip
  shows a failed upload or a refused file. Remove ends the wait of its chip.
- Decision: a refused file holds Send until the member removes it, rather
  than a send without that file, because a send that leaves out a file that
  the member chose, with no word, is worse than one more tap.
- A send gives the IDs of the chips, in their order. After the send, the
  chips leave the composer with the text. When the API refuses the send, the
  field keeps the text and the chips, and Try again sends both again.

## The Upload Route

The two routes of this page follow the rules of the first paragraph of
[Agent sessions: routes](./agent-sessions-routes.md): the transport, the
credential, the scope and member access.

- `POST /v1/projects/{projectId}/agent-attachments` uploads one attachment,
  with the scope `agents:write`. Its body is the raw bytes of the file, sent
  as `application/octet-stream`. A file of zero bytes is a file too.
- The header `X-Mokly-Attachment-Name` gives the name of the file, as
  percent-encoded UTF-8. Reason: the address, and so the access logs, then
  hold no file name.
- The route answers 201 with `attachmentId`, `name`, `mediaType` and
  `sizeBytes`. Each upload makes a new attachment, also for the same bytes.
- Decision: one upload for each file, with a project scope, rather than one
  send request with the files. A project scope lets the New branch dialog
  upload before its branch and its session exist. A separate upload keeps the
  16 KiB body limit of the message routes, and shows the progress of each
  file.
- The route checks, in this order: the credential, any required CSRF and the
  scope, member access, the role and the Free rule of a start. A reviewer
  gets `permission-denied`. A private project on Free gets `plan-required`.
- The route does not check the GitHub account, the repository, the pool, the
  login or the limit of two. Reason: an upload starts no turn.
- A body above 64,000,000 bytes gets `payload-too-large`. A `Content-Length`
  above that limit gets it before the API reads the body.
- The route shares the upload memory and the reception bound of
  [publication uploads](./publication-upload-exchange.md#blob-upload). An
  upload that the API cannot admit returns `upload-unavailable`. A body that
  does not arrive within the bound returns `upload-timeout`.

The API makes the `name`:

- It keeps the part after the last `/` or `\`, removes the control
  characters, and cuts the name to 255 UTF-8 bytes at a character boundary.
- An empty name, a missing header, or a header that is not percent-encoded
  UTF-8 gives the name `attachment`.
- Reason: a bad name is recoverable, so the API fixes it rather than refuse
  it. The file in the sandbox can have another safe name.

The API takes the `mediaType` from the bytes, and ignores the type that the
client sends:

- `image/png`, `image/jpeg`, `image/gif` or `image/webp` only when the bytes
  start with the signature of that type.
- `text/plain; charset=utf-8` for other bytes that are valid UTF-8 and hold
  no NUL byte.
- `application/octet-stream` for every other file.
- Reason: the bytes, not the name, decide what the app draws. So an HTML or
  an SVG file never gets a type that a browser renders.

## Attachments Of A Message

- Both starts and the message route take an optional `attachments`, a list of
  attachment IDs. A missing list is an empty list.
- An ID that the caller did not upload to this project, or an upload that
  expired, as [Retention](#retention) says, gets `validation-failed`. Of a
  repeated ID, the API keeps the first. Decision: a refusal, rather than a
  message without that file, because a message without its file asks the
  agent the wrong thing.
- An attachment can join more than one message of its uploader in the
  project, such as when Try again sends a message again.
- The `message` event gives `attachments`: the `attachmentId`, `name`,
  `mediaType` and `sizeBytes` of each attachment, in the order of the
  request. A message without attachments gives an empty list. Reason: an old
  client reads only the fields that it knows, so the new field breaks none.
- The [session title](./agent-sessions-names-and-tabs.md#session-titles)
  comes from the text only.

## The Read Route

- `GET /v1/projects/{projectId}/agent-sessions/{sessionId}/attachments/{attachmentId}`
  gives the bytes of an attachment of a message of that session, with the
  scope `agents:read`. Every reader with
  [member access](./agent-sessions.md#roles) can read it. Reason: every such
  reader reads the whole log.
- An attachment that no message of that session names gets `not-found`, also
  for its uploader.
- The answer has the `mediaType` as its `Content-Type`, with
  `Content-Disposition: attachment` and the name,
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.
  Reason: no file renders on the origin of the API, so an HTML or an SVG file
  cannot run there.

## Delivery To The Agent

- Mokly writes each attachment of a message into the sandbox before the turn
  that the message starts, and before the message steers a running turn. The
  agent then gets the text of the message and the path of each file.
- The files go into `.context/attachments/` of the checkout, which Git
  ignores, as
  [Mokly connect agents](../mokly-connect-agents.md#attachments) says.
- Mokly keeps its stored copy of each file after the sandbox holds it.
  Decision: Mokly keeps the copy, because a lost sandbox then still gets its
  files again from the store. A deletion of the stored copy once the sandbox
  holds the file was rejected for that reason.
- A message that waits, such as the first message of a start, keeps its
  attachments until a turn takes it, as
  [Messages](./agent-sessions-turns.md#messages) says.
- Each turn writes the attachments of every message that it takes, also when
  an earlier turn wrote them. Reason: Mokly cannot know which files a
  restarted `mokly connect` still holds.
- The attachments of a dropped message never reach the sandbox.
- When an attachment does not reach the sandbox whole, the turn fails with
  the `attachment_missing` error code and offers Try again.
- When the runner of a sandbox cannot take attachments, Mokly sends the text
  and one more line that names each attachment that did not arrive. The agent
  can then tell the member. Reason: warn and continue. Only a sandbox with an
  older release of `mokly connect` meets this.

## The Log

- Under each message, every reader of the log sees one chip for each
  attachment, in the order of the event, as a list named "Attachments". A
  chip gives the name and the size.
- A chip whose `mediaType` is PNG, JPEG, GIF or WebP shows a thumbnail. A
  press opens the picture larger, in a dialog over the viewer that is a sheet
  on a phone. The dialog is named by the file's name, gives the size beside
  it, and has Close.
- Every other chip shows the icon of its kind, text or file, and opens
  nothing. Decision: the log draws only the four picture types, and never
  renders an HTML or an SVG file, because such a file can run code.
- A thumbnail that could not load shows the icon of a missing picture and
  opens nothing. It offers no Try again. Reason: the file reached the agent,
  and a reload of the page loads the thumbnail again.
- A message that a Stop dropped keeps its chips, above "You stopped this
  turn." Reason: the stop line already says that the turn did not run.

## Retention

- Mokly keeps a sent attachment until its project or its workspace is
  deleted, as it keeps the messages of the session. Decision: this
  retention, rather than a deletion of the bytes at the end of the turn or
  after 30 days, because the log then keeps each picture, and Try again keeps
  working.
- An upload that no message names 24 hours after the upload expires, and
  Mokly deletes it.
- [Site legal documents](./site-legal.md#agent-features) gives what the legal
  pages say of attachments.
