---
title: "Comments"
description: "Comment on a screen or on one part of it, reply, resolve the conversation, and find it again in the next publication."
section: "review"
order: 1
status: "ahead"
---

<!-- Source: mokly-cloud protocol/cloud/screen-comments.md -->

## Start a conversation

Open the **Comments** tab beside the screen, write in **Comment on**, and post.
The conversation is then about the whole screen.

To comment on one part, choose **Pick a part** and select it on the screen. When
the part is inside a component, **Comment on** offers the screen, the component
and the element. The component is selected first, because a comment follows a
component best.

Comments are plain text of up to 5,000 characters. Line breaks stay, and HTTP
and HTTPS addresses become links.

## Read and reply

The tab lists the conversations of the screen that you see, newest first. **Open**,
**Resolved** and **All** each show their count. Select a conversation to read it and
reply. New comments from other people appear on their own.

A comment on a part also has a pin on the screen, with the initials of the
person who started the conversation. Select the pin to open the conversation. The pins show
while the Comments tab is selected.

## Resolve a conversation

The person who started a conversation and the project admins resolve and reopen it.
Everyone else with access can reply.

## When the screen changes

A conversation stays on its part in each new publication of the branch or pull
request.

- **May have moved:** Mokly found a part that is probably the same one.
- **Not on this screen:** the part is gone. **View original** opens the commit
  where the conversation started, with its screen and view.
- **This view is hidden:** the conversation started on another view, such as Desktop.
  **Show it** opens that view.

## Edit and delete

You edit and delete your own comments. A project admin can delete any comment,
but edits only their own. A deleted first comment leaves **Comment deleted** in
its place while the conversation has replies.

## Who can comment

Reviewers, members and admins of the project read and write comments. A public
project shows its comments to nobody else.

When a pull request is merged or closed, its conversations stay and take no new
comments. You can still delete your own.
