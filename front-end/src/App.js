import { useEffect, useRef } from 'react';
import AddTaskForm from './components/AddTaskForm';
import TaskList from './components/TaskList';
import { isFocusLost } from './focus';
import { useDoubleClickGuard } from './hooks/useDoubleClickGuard';
import { useTasks } from './hooks/useTasks';
import './App.css';

function App() {
  const { tasks, loaded, loading, loadError, notice, load, add, update, remove } = useTasks();
  const newTaskRef = useRef(null);
  const retryRef = useRef(null);
  const retried = useRef(false);
  const doubleClickGuard = useDoubleClickGuard();

  // The Retry button disappears while loading, so hand focus on afterwards.
  useEffect(() => {
    if (loading || !retried.current) return;
    retried.current = false;
    if (!isFocusLost()) return;
    (loadError ? retryRef : newTaskRef).current.focus();
  }, [loading, loadError]);

  function retry() {
    retried.current = true;
    load();
  }

  return (
    <main className="app" {...doubleClickGuard}>
      <h1>Todo list</h1>
      <AddTaskForm inputRef={newTaskRef} disabled={!loaded} onAdd={add} />
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}
      {loadError && (
        <div className="load-error">
          <p className="error" role="alert">
            {loadError}
          </p>
          <button type="button" ref={retryRef} onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {!loaded && loading && (
        <p className="hint" role="status">
          Loading your tasks…
        </p>
      )}
      {loaded && !loading && !loadError && tasks.length === 0 && (
        <p className="hint">No tasks yet. Add your first one above.</p>
      )}
      {loaded && (
        <TaskList
          tasks={tasks}
          onUpdate={update}
          onRemove={remove}
          fallbackFocusRef={newTaskRef}
        />
      )}
    </main>
  );
}

export default App;
