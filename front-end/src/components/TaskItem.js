import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { focusIfLost, holdsFocus } from '../focus';
import { checkTitle } from '../taskTitle';

/**
 * One row of the list. `data-row-focus` marks the control that receives focus
 * when a neighbouring row is removed: Delete, or its equivalent in other modes.
 */
export default function TaskItem({ task, onUpdate, onDelete }) {
  const [mode, setMode] = useState('view'); // 'view' | 'edit' | 'confirm-delete'
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(null);
  const [isPending, setIsPending] = useState(false);
  const pendingRef = useRef(false); // two events can fire before a re-render
  const rowRef = useRef(null);
  const editFieldRef = useRef(null);
  const editButtonRef = useRef(null);
  const deleteButtonRef = useRef(null);
  const cancelDeleteRef = useRef(null);
  const errorId = useId();

  function switchMode(nextMode, focusRef) {
    // The row is gone if the API said the task no longer exists.
    if (pendingRef.current || !rowRef.current) return;
    const shouldMoveFocus = holdsFocus(rowRef.current);
    flushSync(() => {
      setMode(nextMode);
      setDraft(task.title);
      setError(null);
    });
    if (shouldMoveFocus) focusRef.current.focus();
  }

  const startEditing = () => switchMode('edit', editFieldRef);
  const stopEditing = () => switchMode('view', editButtonRef);
  const askToDelete = () => switchMode('confirm-delete', cancelDeleteRef);
  const keepTask = () => switchMode('view', deleteButtonRef);

  /** Runs one request at a time for this task. Returns whether it succeeded. */
  async function run(request, getMessage) {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setIsPending(true);
    setError(null);
    try {
      await request();
      return true;
    } catch (failure) {
      setError(getMessage(failure));
      return false;
    } finally {
      // Render the result before accepting another action, which would use the old task.
      flushSync(() => setIsPending(false));
      pendingRef.current = false;
    }
  }

  function toggleCompleted() {
    run(
      () => onUpdate(task, { completed: !task.completed }, rowRef.current),
      () => 'We couldn’t update this task. Please try again.'
    );
  }

  async function saveTitle(event) {
    event.preventDefault();
    if (pendingRef.current) return;

    const { title, error: titleError } = checkTitle(draft);
    if (titleError) {
      setError(titleError);
      editFieldRef.current.focus();
      return;
    }

    const saved = await run(
      () => onUpdate(task, { title }, rowRef.current),
      (failure) =>
        (failure.status === 400 && failure.detail) || 'We couldn’t save your change. Please try again.'
    );
    if (saved) stopEditing();
  }

  function confirmDelete(event) {
    focusIfLost(event.currentTarget);
    run(
      () => onDelete(task, rowRef.current),
      () => 'We couldn’t delete this task. Please try again.'
    );
  }

  function handleKeyDown(event) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    if (mode === 'edit') stopEditing();
    if (mode === 'confirm-delete') keepTask();
  }

  const pendingProps = { 'aria-disabled': isPending || undefined };

  return (
    <li
      ref={rowRef}
      className={`task ${task.completed ? 'task-completed' : ''}`}
      aria-busy={isPending || undefined}
      onKeyDown={handleKeyDown}
    >
      {mode === 'edit' ? (
        <form className="edit-form" onSubmit={saveTitle} noValidate>
          <input
            ref={editFieldRef}
            className="text-field"
            type="text"
            autoComplete="off"
            aria-label={`Title of ${task.title}`}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
            readOnly={isPending}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            data-row-focus
          />
          <div className="task-actions">
            <button
              type="submit"
              className="button button-primary"
              aria-label={`Save ${task.title}`}
              onClick={(event) => focusIfLost(event.currentTarget)}
              {...pendingProps}
            >
              Save
            </button>
            <button
              type="button"
              className="button button-quiet"
              aria-label={`Cancel editing ${task.title}`}
              onClick={stopEditing}
              {...pendingProps}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <label className="task-label">
          <input
            type="checkbox"
            className="task-checkbox"
            aria-label={`Completed: ${task.title}`}
            checked={task.completed}
            onChange={toggleCompleted}
            {...pendingProps}
          />
          <span className="task-title">{task.title}</span>
        </label>
      )}

      {mode === 'view' && (
        <div className="task-actions">
          <button
            ref={editButtonRef}
            type="button"
            className="button button-quiet"
            aria-label={`Edit ${task.title}`}
            onClick={startEditing}
            {...pendingProps}
          >
            Edit
          </button>
          <button
            ref={deleteButtonRef}
            type="button"
            className="button button-quiet button-delete"
            aria-label={`Delete ${task.title}`}
            onClick={askToDelete}
            data-row-focus
            {...pendingProps}
          >
            Delete
          </button>
        </div>
      )}

      {mode === 'confirm-delete' && (
        <div className="confirm-delete" role="group" aria-label="Delete this task?">
          <p>Delete this task?</p>
          <div className="task-actions">
            <button
              type="button"
              className="button button-danger"
              aria-label={`Confirm delete ${task.title}`}
              onClick={confirmDelete}
              {...pendingProps}
            >
              Delete
            </button>
            <button
              ref={cancelDeleteRef}
              type="button"
              className="button button-quiet"
              aria-label={`Cancel deleting ${task.title}`}
              onClick={keepTask}
              data-row-focus
              {...pendingProps}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p id={errorId} className="error-message" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
