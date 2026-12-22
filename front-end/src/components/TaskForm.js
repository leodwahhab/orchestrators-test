import { useRef, useState } from 'react';
import { describeFailure } from '../errorMessages';
import { isFocusLost } from '../focus';
import useBusy from '../hooks/useBusy';
import { validateTitle } from '../taskTitle';
import FieldError from './FieldError';

// Long enough to cover the second half of a double click or double Enter.
const REPEAT_WINDOW_MS = 500;

export default function TaskForm({ onAdd, inputRef }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const { isBusy, runOnce } = useBusy();
  const isSaving = isBusy('add');
  const lastAddedAt = useRef(-Infinity);
  const form = useRef(null);

  function focusInput() {
    if (isFocusLost() || form.current?.contains(document.activeElement)) {
      inputRef.current?.focus();
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const isRepeat =
      text === '' && Date.now() - lastAddedAt.current < REPEAT_WINDOW_MS;
    if (isRepeat) {
      focusInput();
      return;
    }
    const { title, error: titleError } = validateTitle(text);
    setError(titleError);
    if (titleError) {
      focusInput();
      return;
    }
    runOnce('add', async () => {
      try {
        await onAdd(title);
        setText('');
        lastAddedAt.current = Date.now();
      } catch (failure) {
        setError(describeFailure(failure, 'add the task'));
      }
      focusInput();
    });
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
        >
          Add
        </button>
      </div>
      <FieldError id="new-task-error" message={error} />
    </form>
  );
}
