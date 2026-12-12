import { Check } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Button } from "../button";
import { errorMessage } from "../error-state";
import { Field } from "../field";
import { Input } from "../input";
import { Textarea } from "../textarea";

export interface NoteDraft {
  readonly title: string;
  readonly body: string;
}

export interface NoteEditorProps {
  readonly defaultValue?: NoteDraft;
  /** Saves; reject with a message-bearing error to show it under the form. */
  readonly onSave: (draft: NoteDraft) => Promise<void>;
  readonly onCancel?: () => void;
  /** The primary button's text ("Create note", "Save"). */
  readonly submitLabel?: string;
  readonly titleMax?: number;
  readonly bodyMax?: number;
  /** Moves focus to the Title field when the form appears (a form the user just opened). */
  readonly autoFocus?: boolean;
}

/**
 * The form to write or edit a note: a title (required) and a plain-text body. Keeps the
 * draft when saving fails and shows why.
 */
export function NoteEditor({
  defaultValue = { title: "", body: "" },
  onSave,
  onCancel,
  submitLabel = "Save",
  titleMax = 200,
  bodyMax = 20_000,
  autoFocus = false,
}: NoteEditorProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  // After paint: a menu or palette that opened the form may still be returning focus.
  useEffect(() => {
    if (!autoFocus) return;
    const frame = requestAnimationFrame(() => {
      const field = titleRef.current;
      // Do not steal focus if the user already started editing the body.
      if (field && !field.form?.contains(document.activeElement)) field.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [autoFocus]);
  const [title, setTitle] = useState(defaultValue.title);
  const [body, setBody] = useState(defaultValue.body);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError("A note needs a title");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ title: title.trim(), body });
    } catch (caught) {
      setError(errorMessage(caught, "Couldn't save the note"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Field label="Title" error={titleError}>
        <Input
          ref={titleRef}
          readOnly={saving}
          value={title}
          maxLength={titleMax}
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(null);
          }}
        />
      </Field>
      <Field label="Note" optional description="Plain text.">
        <Textarea
          value={body}
          rows={8}
          readOnly={saving}
          maxLength={bodyMax}
          onChange={(event) => setBody(event.target.value)}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-2 max-sm:[&_button]:h-10">
        {onCancel ? (
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          icon={<Check aria-hidden />}
          loading={saving}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
