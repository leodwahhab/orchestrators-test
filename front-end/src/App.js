import { useEffect, useRef, useState } from 'react';
import LoadError from './components/LoadError';
import TaskFilter from './components/TaskFilter';
import TaskForm from './components/TaskForm';
import TaskList from './components/TaskList';
import { describeFailure, isTaskGone, quoteTitle } from './errorMessages';
import { isFocusLost } from './focus';
import useBusy from './hooks/useBusy';
import useFocusAfterRowLeaves from './hooks/useFocusAfterRowLeaves';
import useTasks from './hooks/useTasks';

const MATCHES = {
  all: () => true,
  active: (task) => !task.completed,
  completed: (task) => task.completed,
};

export default function App() {
  const { tasks, loadStatus, reload, add, update, remove } = useTasks();
  // Held here, not in the rows, so that hiding a row does not unlock it.
  const { isBusy, runOnce } = useBusy();
  const [filter, setFilter] = useState('all');
  const [failure, setFailure] = useState('');
  const addField = useRef(null);
  const retryButton = useRef(null);
  const hasRetried = useRef(false);

  const visibleTasks = tasks.filter(MATCHES[filter]);
  const activeCount = tasks.filter(MATCHES.active).length;
  const isReady = loadStatus === 'ready';

  useFocusAfterRowLeaves({ tasks, visibleTasks, filter, addField });

  useEffect(() => {
    // "Try again" disappears while loading, taking the focus with it.
    if (hasRetried.current && isFocusLost()) {
      (addField.current || retryButton.current)?.focus();
    }
  }, [loadStatus]);

  useEffect(() => {
    // The message can push the focused control off screen, or cover it.
    // (jsdom has no scrollIntoView.)
    if (failure && !isFocusLost()) {
      document.activeElement.scrollIntoView?.({ block: 'nearest' });
    }
  }, [failure]);

  function handleRetry() {
    hasRetried.current = true;
    reload();
  }

  function handleFilterChange(nextFilter) {
    setFailure('');
    setFilter(nextFilter);
  }

  async function handleAdd(title) {
    setFailure('');
    await add(title);
    setFilter((current) => (current === 'completed' ? 'all' : current));
  }

  async function handleToggle({ id, title, completed }) {
    setFailure('');
    try {
      await update(id, { completed: !completed });
    } catch (error) {
      setFailure(describeFailure(error, `update ${quoteTitle(title)}`));
    }
  }

  async function handleRename({ id }, title) {
    setFailure('');
    try {
      await update(id, { title });
    } catch (error) {
      if (!isTaskGone(error)) {
        throw error;
      }
      setFailure(describeFailure(error));
    }
  }

  function handleRenameFailedUnseen({ title }, error) {
    setFailure(describeFailure(error, `rename ${quoteTitle(title)}`));
  }

  async function handleDelete({ id, title }) {
    setFailure('');
    try {
      await remove(id);
    } catch (error) {
      setFailure(describeFailure(error, `delete ${quoteTitle(title)}`));
    }
  }

  return (
    <main className="page">
      <h1>Todo list</h1>

      {/* Always mounted: some screen readers miss a live region that is added
          together with its text. */}
      <p role="status" className="loading">
        {loadStatus === 'loading' ? 'Loading tasks...' : ''}
      </p>

      {loadStatus === 'error' && (
        <LoadError onRetry={handleRetry} buttonRef={retryButton} />
      )}

      {isReady && <TaskForm onAdd={handleAdd} inputRef={addField} />}

      <div role="alert" className="failure">
        {failure && <p>{failure}</p>}
      </div>

      {isReady && (
        <section className="panel" aria-label="Your tasks">
          <TaskFilter
            filter={filter}
            onChange={handleFilterChange}
            activeCount={activeCount}
          />
          <TaskList
            tasks={visibleTasks}
            filter={filter}
            hasTasks={tasks.length > 0}
            isBusy={isBusy}
            runOnce={runOnce}
            onToggle={handleToggle}
            onRename={handleRename}
            onRenameFailedUnseen={handleRenameFailedUnseen}
            onDelete={handleDelete}
          />
        </section>
      )}
    </main>
  );
}
