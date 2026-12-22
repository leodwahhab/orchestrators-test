import { useEffect, useRef, useState } from 'react';
import { isFocusLost } from '../focus';
import { BLANK_TITLE_MESSAGE } from '../messages';

function AddTaskForm({ disabled, inputRef, onAdd }) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refocus = useRef(false);
  const formRef = useRef(null);

  // The input can only take focus again once it is enabled.
  useEffect(() => {
    if (busy || !refocus.current) return;
    refocus.current = false;
    if (isFocusLost() || formRef.current.contains(document.activeElement)) {
      inputRef.current.focus();
    }
  }, [busy, inputRef]);

  function handleChange(event) {
    setTitle(event.target.value);
    if (error === BLANK_TITLE_MESSAGE && event.target.value.trim()) {
      setError('');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError(BLANK_TITLE_MESSAGE);
      inputRef.current.focus();
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onAdd(trimmed);
      setTitle('');
    } catch (failure) {
      setError(failure.message);
    }
    refocus.current = true;
    setBusy(false);
  }

  return (
    <form ref={formRef} className="add-form" onSubmit={handleSubmit} aria-busy={busy}>
      <label htmlFor="new-task">New task</label>
      <div className="add-row">
        <input
          id="new-task"
          ref={inputRef}
          type="text"
          autoComplete="off"
          value={title}
          onChange={handleChange}
          disabled={disabled || busy}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'new-task-error' : undefined}
        />
        <button type="submit" className="primary" disabled={disabled || busy}>
          {busy ? 'Adding…' : 'Add task'}
        </button>
      </div>
      {error && (
        <p id="new-task-error" className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export default AddTaskForm;
