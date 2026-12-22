import { useLayoutEffect, useRef } from 'react';
import { isFocusLost } from '../focus';

export const rowId = (taskId) => `task-${taskId}`;

function focusRow(taskId, control) {
  const row = document.getElementById(rowId(taskId));
  // A row being edited or deleted does not show all its usual controls.
  const target =
    row.querySelector(`[data-control="${control}"]`) ||
    row.querySelector('input, button');
  target.focus();
}

// When a change to a task takes its row out of view along with the focus,
// moves focus to the next visible row, else the previous one, else addField.
export default function useFocusAfterRowLeaves({
  tasks,
  visibleTasks,
  filter,
  addField,
}) {
  const previous = useRef({ visibleTasks, filter });

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { visibleTasks, filter };

    if (before.filter !== filter || !isFocusLost()) {
      return;
    }
    const isVisible = ({ id }) => visibleTasks.some((task) => task.id === id);
    const index = before.visibleTasks.findIndex((task) => !isVisible(task));
    if (index === -1) {
      return;
    }

    const neighbour =
      before.visibleTasks.slice(index + 1).find(isVisible) ||
      before.visibleTasks.slice(0, index).reverse().find(isVisible);
    if (!neighbour) {
      addField.current?.focus();
      return;
    }
    const leftId = before.visibleTasks[index].id;
    const wasFilteredOut = tasks.some((task) => task.id === leftId);
    focusRow(neighbour.id, wasFilteredOut ? 'checkbox' : 'edit');
  });
}
