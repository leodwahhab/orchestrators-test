import { useEffect, useRef } from 'react';
import { isFocusLost } from '../focus';
import TaskItem, { checkboxId } from './TaskItem';

function TaskList({ tasks, onUpdate, onRemove, fallbackFocusRef }) {
  const previousIds = useRef([]);

  // When a row disappears while holding focus, move to its neighbour.
  useEffect(() => {
    const before = previousIds.current;
    previousIds.current = tasks.map((task) => task.id);
    const removedAt = before.findIndex((id) => !previousIds.current.includes(id));
    if (removedAt === -1 || !isFocusLost()) return;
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
        <TaskItem key={task.id} task={task} onUpdate={onUpdate} onRemove={onRemove} />
      ))}
    </ul>
  );
}

export default TaskList;
