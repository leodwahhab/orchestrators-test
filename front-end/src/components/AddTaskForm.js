import { useId, useRef, useState } from 'react';
import { holdsFocus } from '../focus';
import { checkTitle } from '../taskTitle';

export default function AddTaskForm({ fieldRef, disabled, onAdd }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false); // two submits can fire before a re-render
  const formRef = useRef(null);
  const fieldId = useId();
  const errorId = useId();

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingRef.current) return;

    const { title, error: titleError } = checkTitle(text);
    setError(titleError);
    if (titleError) {
      fieldRef.current.focus();
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      await onAdd(title);
      setText('');
      if (holdsFocus(formRef.current)) fieldRef.current.focus();
    } catch (failure) {
      setError(
        (failure.status === 400 && failure.detail) || 'We couldn’t save this task. Please try again.'
      );
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <form ref={formRef} className="add-form" onSubmit={handleSubmit} noValidate>
      <label htmlFor={fieldId}>What do you need to do?</label>
      <div className="add-form-row">
        <input
          ref={fieldRef}
          id={fieldId}
          className="text-field"
          type="text"
          autoComplete="off"
          placeholder="e.g. Buy milk"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          disabled={disabled}
          readOnly={isSaving}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <button
          type="submit"
          className="button button-primary"
          disabled={disabled}
          aria-disabled={isSaving || undefined}
        >
          Add
        </button>
      </div>
      {error && (
        <p id={errorId} className="error-message" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
