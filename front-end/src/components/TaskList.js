import TaskItem from './TaskItem';

export default function TaskList({ tasks, onUpdate, onDelete }) {
  if (tasks.length === 0) {
    return (
      <div className="panel empty">
        <EmptyIllustration />
        <h2>Nothing to do yet</h2>
        <p>Add your first task above and it will show up here.</p>
      </div>
    );
  }

  return (
    <ul className="panel task-list" aria-label="Tasks">
      {tasks.map((task) => (
        <TaskItem key={task.id} task={task} onUpdate={onUpdate} onDelete={onDelete} />
      ))}
    </ul>
  );
}

function EmptyIllustration() {
  return (
    <svg className="empty-illustration" viewBox="0 0 160 120" aria-hidden="true">
      <circle className="sun" cx="112" cy="42" r="30" />
      <rect className="sheet" x="34" y="22" width="74" height="88" rx="10" transform="rotate(-5 71 66)" />
      <g className="lines" transform="rotate(-5 71 66)">
        <circle cx="50" cy="46" r="5" />
        <path d="M64 46h30" />
        <circle cx="50" cy="66" r="5" />
        <path d="M64 66h22" />
        <circle cx="50" cy="86" r="5" />
        <path d="M64 86h27" />
      </g>
    </svg>
  );
}
