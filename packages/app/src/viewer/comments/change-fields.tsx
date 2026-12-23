import { Action } from "../../components/action";
import { MessageField } from "../../components/message-field";
import { writeFailure } from "../../components/write-failure";
import type { Write } from "../../settings/write";

import { CommentText } from "./comment-text";
import { commentCopy } from "./copy";

/**
 * The edit of the reader's own comment: its text in the field named Edit
 * comment, then Cancel and Save. After a version conflict, the thread was
 * read again and the field kept the reader's text; the write failure says so
 * above Save.
 */
export function EditField(props: {
  text: string;
  onText: (next: string) => void;
  conflict: boolean;
  write: Write;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { write } = props;
  const save = (
    <Action
      label={commentCopy.save}
      tone="primary"
      size="sm"
      write={write}
      operation={commentCopy.savingHeard}
      onPress={props.onSave}
    />
  );
  return (
    <div className="fo-comments-edit">
      <div className="fo-comments-box">
        <MessageField
          name={commentCopy.editField}
          value={props.text}
          onChange={props.onText}
          rows={2}
          disabled={write.working}
        />
      </div>
      <div className="fo-comments-edit-foot">
        <Action
          label={commentCopy.cancel}
          tone="quiet"
          size="sm"
          onPress={props.onCancel}
        />
        {props.conflict
          ? writeFailure(commentCopy.conflict, write.error, save)
          : write.around(save)}
      </div>
    </div>
  );
}

/** The question before a delete, under the comment's text, which stays. */
export function DeleteQuestion(props: {
  text: string;
  write: Write;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="fo-comments-delete">
      <CommentText>{props.text}</CommentText>
      <div className="fo-comments-ask">
        <p className="fo-comments-question">{commentCopy.deleteQuestion}</p>
        <div className="fo-comments-edit-foot">
          <Action
            label={commentCopy.cancel}
            tone="quiet"
            size="sm"
            onPress={props.onCancel}
          />
          {props.write.around(
            <Action
              label={commentCopy.delete}
              tone="danger"
              size="sm"
              write={props.write}
              operation={commentCopy.deletingHeard}
              onPress={props.onDelete}
            />,
          )}
        </div>
      </div>
    </div>
  );
}
