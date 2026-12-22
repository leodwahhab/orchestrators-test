import { useEffect, useRef, useState } from 'react';
import { isFocusLost } from '../focus';
import { BLANK_TITLE_MESSAGE } from '../messages';

export const checkboxId = (id) => `task-${id}-done`;

function TaskItem({ task, onUpdate, onRemove, rowsJustMoved }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const rowRef = useRef(null);
  const checkboxRef = useRef(null);
  const inputRef = useRef(null);
  const editRef = useRef(null);
  const deleteRef = useRef(null);
  const focusNext = useRef(null);

  // Runs after a render so the target exists and is enabled. It never pulls
  // focus away from something else the user has moved to.
  useEffect(() => {
    if (busy || !focusNext.current) return;
    const target = focusNext.current.current;
    focusNext.current = null;
    if (isFocusLost() || rowRef.current.contains(document.activeElement)) {
      target?.focus();
    }
  });

  // While the request runs the row is disabled. `onFailureFocus` is the control
  // that gets focus back if the server refuses.
  async function run(action, onFailureFocus) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
      focusNext.current = onFailureFocus;
    }
    setBusy(false);
  }

  // Every handler for a click in the row first asks rowsJustMoved(): the second
  // click of a double click on Delete lands on whatever has moved under it.
  function toggle() {
    if (rowsJustMoved()) return;
    run(async () => {
      await onUpdate(task, { done: !task.done });
      focusNext.current = checkboxRef;
    }, checkboxRef);
  }

  function remove() {
    if (rowsJustMoved()) return;
    run(() => onRemove(task.id), deleteRef);
  }

  function startEditing() {
    if (rowsJustMoved()) return;
    setDraft(task.title);
    setError('');
    setEditing(true);
    focusNext.current = inputRef;
  }

  function stopEditing() {
    setError('');
    setEditing(false);
    focusNext.current = editRef;
  }

  function cancelEditing() {
    if (rowsJustMoved()) return;
    stopEditing();
  }

  function handleChange(event) {
    setDraft(event.target.value);
    if (error === BLANK_TITLE_MESSAGE && event.target.value.trim()) {
      setError('');
    }
  }

  function save(event) {
    event.preventDefault();
    if (rowsJustMoved()) return;
    const title = draft.trim();
    if (!title) {
      setError(BLANK_TITLE_MESSAGE);
      focusNext.current = inputRef;
      return;
    }
    if (title === task.title) {
      stopEditing();
      return;
    }
    run(async () => {
      await onUpdate(task, { title });
      stopEditing();
    }, inputRef);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !busy) {
      event.preventDefault();
      stopEditing();
    }
  }

  const errorId = `task-${task.id}-error`;

  return (
    <li ref={rowRef} className={task.done ? 'task done' : 'task'} aria-busy={busy}>
      {editing ? (
        <form className="task-row" onSubmit={save} onKeyDown={handleKeyDown}>
          <label htmlFor={`task-${task.id}-title`} className="visually-hidden">
            New title for {task.title}
          </label>
          <input
            id={`task-${task.id}-title`}
            ref={inputRef}
            className="edit-input"
            type="text"
            autoComplete="off"
            value={draft}
            onChange={handleChange}
            disabled={busy}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          <div className="actions">
            <button type="submit" className="primary" disabled={busy} aria-label={`Save ${task.title}`}>
              Save
            </button>
            <button type="button" onClick={cancelEditing} disabled={busy} aria-label={`Cancel editing ${task.title}`}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="task-row">
          <input
            id={checkboxId(task.id)}
            ref={checkboxRef}
            type="checkbox"
            checked={task.done}
            onChange={toggle}
            disabled={busy}
          />
          <label htmlFor={checkboxId(task.id)} className="task-title">
            {task.title}
          </label>
          <div className="actions">
            <button type="button" ref={editRef} onClick={startEditing} disabled={busy} aria-label={`Edit ${task.title}`}>
              Edit
            </button>
            <button type="button" ref={deleteRef} className="danger" onClick={remove} disabled={busy} aria-label={`Delete ${task.title}`}>
              Delete
            </button>
          </div>
        </div>
      )}
      {busy && (
        <p className="saving" role="status">
          Saving…
        </p>
      )}
      {error && (
        <p id={errorId} className="error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

export default TaskItem;
