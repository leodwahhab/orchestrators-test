import { useEffect, useRef, useState } from 'react';
import { describeFailure } from '../errorMessages';
import { validateTitle } from '../taskTitle';
import FieldError from './FieldError';

export default function TaskEditor({
  task,
  isBusy,
  runOnce,
  onSave,
  onFailedUnseen,
  onCancel,
}) {
  const [text, setText] = useState(task.title);
  const [error, setError] = useState('');
  const input = useRef(null);
  const errorId = `edit-error-${task.id}`;

  useEffect(() => {
    const end = input.current.value.length;
    input.current.focus();
    input.current.setSelectionRange(end, end);
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    const { title, error: titleError } = validateTitle(text);
    if (titleError) {
      setError(titleError);
      input.current.focus();
      return;
    }
    runOnce(async () => {
      setError('');
      try {
        await onSave(title);
      } catch (failure) {
        // Changing the filter can hide this row, and its error, while saving.
        if (input.current) {
          setError(describeFailure(failure, 'save the new title'));
        } else {
          onFailedUnseen(failure);
        }
      }
    });
  }

  function handleKeyDown(event) {
    // While composing (e.g. Japanese input), Escape belongs to the keyboard.
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      onCancel();
    }
  }

  return (
    <form
      className="task-editor"
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      noValidate
    >
      <input
        className="text-field"
        type="text"
        autoComplete="off"
        aria-label={`Title of ${task.title}`}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError('');
        }}
        readOnly={isBusy}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId}
        ref={input}
      />
      <FieldError id={errorId} message={error} />
      <div className="task-actions">
        <button
          type="submit"
          className="button button-primary"
          aria-label={`Save ${task.title}`}
          aria-disabled={isBusy}
        >
          Save
        </button>
        <button
          type="button"
          className="button button-secondary"
          aria-label={`Cancel editing ${task.title}`}
          aria-disabled={isBusy}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
