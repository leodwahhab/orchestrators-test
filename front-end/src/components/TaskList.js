import TaskItem from './TaskItem';

const NO_MATCHES = {
  active: 'No active tasks. Everything is done!',
  completed: 'No completed tasks yet.',
};

export default function TaskList({
  tasks,
  filter,
  hasTasks,
  isBusy,
  runOnce,
  ...actions
}) {
  if (tasks.length === 0) {
    return (
      <p className="empty">
        {hasTasks
          ? NO_MATCHES[filter]
          : 'No tasks yet. Add your first one above.'}
      </p>
    );
  }
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          isBusy={isBusy(task.id)}
          runOnce={(action) => runOnce(task.id, action)}
          {...actions}
        />
      ))}
    </ul>
  );
}
