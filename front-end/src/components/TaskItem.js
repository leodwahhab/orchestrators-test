import { useLayoutEffect, useRef, useState } from 'react';
import { isFocusLost } from '../focus';
import { rowId } from '../hooks/useFocusAfterRowLeaves';
import ConfirmDelete from './ConfirmDelete';
import TaskEditor from './TaskEditor';

export default function TaskItem({
  task,
  isBusy,
  runOnce,
  onToggle,
  onRename,
  onRenameFailedUnseen,
  onDelete,
}) {
  const [mode, setMode] = useState('view');
  const editButton = useRef(null);
  const deleteButton = useRef(null);
  const previousMode = useRef(mode);

  useLayoutEffect(() => {
    const cameFrom = previousMode.current;
    previousMode.current = mode;
    if (mode === 'view' && cameFrom !== 'view' && isFocusLost()) {
      const opener = cameFrom === 'edit' ? editButton : deleteButton;
      opener.current.focus();
    }
  }, [mode]);

  const open = (nextMode) => {
    if (!isBusy) {
      setMode(nextMode);
    }
  };
  const close = () => open('view');

  const className = [
    'task',
    task.completed && 'task-completed',
    mode === 'confirm' && 'task-confirming',
    isBusy && 'task-busy',
  ]
    .filter(Boolean)
    .join(' ');

  if (mode === 'edit') {
    return (
      <li id={rowId(task.id)} className={className}>
        <TaskEditor
          task={task}
          isBusy={isBusy}
          runOnce={runOnce}
          onSave={async (title) => {
            await onRename(task, title);
            setMode('view');
          }}
          onFailedUnseen={(error) => onRenameFailedUnseen(task, error)}
          onCancel={close}
        />
      </li>
    );
  }

  return (
    <li id={rowId(task.id)} className={className}>
      <label className="task-label">
        <input
          type="checkbox"
          data-control="checkbox"
          checked={task.completed}
          onChange={() => runOnce(() => onToggle(task))}
          aria-disabled={isBusy}
        />
        <span className="task-title">{task.title}</span>
      </label>

      {mode === 'confirm' ? (
        <ConfirmDelete
          title={task.title}
          isBusy={isBusy}
          onConfirm={() => runOnce(() => onDelete(task))}
          onCancel={close}
        />
      ) : (
        <div className="task-actions">
          <button
            type="button"
            className="button button-quiet"
            data-control="edit"
            aria-label={`Edit ${task.title}`}
            aria-disabled={isBusy}
            onClick={() => open('edit')}
            ref={editButton}
          >
            Edit
          </button>
          <button
            type="button"
            className="button button-quiet button-quiet-danger"
            aria-label={`Delete ${task.title}`}
            aria-disabled={isBusy}
            onClick={() => open('confirm')}
            ref={deleteButton}
          >
            Delete
          </button>
        </div>
      )}
    </li>
  );
}
