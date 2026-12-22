const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
];

export default function TaskFilter({ filter, onChange, activeCount }) {
  return (
    <div className="toolbar">
      <div role="group" aria-label="Filter tasks" className="filters">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            className="filter"
            aria-pressed={value === filter}
            onClick={() => onChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="count">
        {`${activeCount} ${activeCount === 1 ? 'task' : 'tasks'} left`}
      </p>
    </div>
  );
}
