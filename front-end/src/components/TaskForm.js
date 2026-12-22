import { useRef, useState } from 'react';
import { describeFailure } from '../errorMessages';
import { isFocusLost } from '../focus';
import useBusy from '../hooks/useBusy';
import { validateTitle } from '../taskTitle';
import FieldError from './FieldError';

export default function TaskForm({ onAdd, inputRef }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [isSaving, runOnce] = useBusy();
  const form = useRef(null);

  function focusInput() {
    if (isFocusLost() || form.current?.contains(document.activeElement)) {
      inputRef.current?.focus();
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const { title, error: titleError } = validateTitle(text);
    setError(titleError);
    if (titleError) {
      focusInput();
      return;
    }
    runOnce(async () => {
      try {
        await onAdd(title);
        setText('');
      } catch (failure) {
        setError(describeFailure(failure, 'add the task'));
      }
      focusInput();
    });
  }

  function ignoreDoubleClick(event) {
    // A quick reply may already have cleared the field by the second click,
    // which would then complain about an empty title.
    if (event.detail > 1) {
      event.preventDefault();
    }
  }

  return (
    <form className="task-form" onSubmit={handleSubmit} noValidate ref={form}>
      <label htmlFor="new-task">What do you need to do?</label>
      <div className="field-row">
        <input
          id="new-task"
          className="text-field"
          type="text"
          autoComplete="off"
          placeholder="e.g. Buy milk"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError('');
          }}
          readOnly={isSaving}
          aria-invalid={Boolean(error)}
          aria-describedby="new-task-error"
          ref={inputRef}
        />
        <button
          type="submit"
          className="button button-primary"
          aria-disabled={isSaving}
          onClick={ignoreDoubleClick}
        >
          Add
        </button>
      </div>
      <FieldError id="new-task-error" message={error} />
    </form>
  );
}
