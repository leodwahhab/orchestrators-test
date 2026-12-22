import { useCallback, useLayoutEffect, useRef } from 'react';
import { isFocusLost } from '../focus';
import TaskItem, { checkboxId } from './TaskItem';

// Long enough to swallow the second click of a double click.
export const SETTLE_MS = 500;

function TaskList({ tasks, onUpdate, onRemove, fallbackFocusRef }) {
  const previousIds = useRef([]);
  const rowRemovedAt = useRef(-Infinity);

  // True right after a row disappeared: the rows below have just moved, so a
  // click may land on a task the user did not aim at.
  const rowsJustMoved = useCallback(() => performance.now() - rowRemovedAt.current < SETTLE_MS, []);

  // Records when a row disappears and, if it held focus, moves to its neighbour.
  // A layout effect, so it runs before the next click can be handled.
  useLayoutEffect(() => {
    const before = previousIds.current;
    previousIds.current = tasks.map((task) => task.id);
    const removedAt = before.findIndex((id) => !previousIds.current.includes(id));
    if (removedAt === -1) return;
    rowRemovedAt.current = performance.now();
    if (!isFocusLost()) return;
    const neighbour = tasks[Math.min(removedAt, tasks.length - 1)];
    const checkbox = neighbour && document.getElementById(checkboxId(neighbour.id));
    if (checkbox && !checkbox.disabled) {
      checkbox.focus();
    } else {
      fallbackFocusRef.current.focus();
    }
  }, [tasks, fallbackFocusRef]);

  return (
    <ul className="task-list" aria-label="Tasks">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          onUpdate={onUpdate}
          onRemove={onRemove}
          rowsJustMoved={rowsJustMoved}
        />
      ))}
    </ul>
  );
}

export default TaskList;
