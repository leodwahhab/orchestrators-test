import { useEffect, useRef } from 'react';

export default function ConfirmDelete({ title, isBusy, onConfirm, onCancel }) {
  const cancelButton = useRef(null);

  useEffect(() => {
    cancelButton.current.focus();
  }, []);

  return (
    <div
      role="group"
      aria-label={`Delete ${title}?`}
      className="task-confirm"
      onKeyDown={(event) => event.key === 'Escape' && onCancel()}
    >
      <p>Delete this task?</p>
      <div className="task-actions">
        <button
          type="button"
          className="button button-danger"
          aria-label={`Confirm delete ${title}`}
          aria-disabled={isBusy}
          onClick={onConfirm}
        >
          Delete
        </button>
        <button
          type="button"
          className="button button-secondary"
          aria-label={`Cancel deleting ${title}`}
          aria-disabled={isBusy}
          onClick={onCancel}
          ref={cancelButton}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
