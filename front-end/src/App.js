import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import './App.css';
import { createTask, deleteTask, listTasks, updateTask } from './api/tasks';
import AddTaskForm from './components/AddTaskForm';
import TaskList from './components/TaskList';
import { holdsFocus } from './focus';
import { useStrayClickGuard } from './useStrayClickGuard';

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [loadState, setLoadState] = useState('loading'); // 'loading' | 'ready' | 'failed'
  const [loadAttempt, setLoadAttempt] = useState(1);
  const [missingTask, setMissingTask] = useState(null);
  const addFieldRef = useRef(null);
  const retryButtonRef = useRef(null);
  const strayClickGuard = useStrayClickGuard();

  useEffect(() => {
    let ignore = false;
    listTasks().then(
      (loadedTasks) => {
        if (ignore) return;
        setTasks(loadedTasks);
        setLoadState('ready');
      },
      () => {
        if (!ignore) setLoadState('failed');
      }
    );
    return () => {
      ignore = true;
    };
  }, [loadAttempt]);

  // "Try again" disappears while loading, so give focus a new home afterwards.
  useEffect(() => {
    if (loadAttempt === 1) return;
    if (loadState === 'ready') addFieldRef.current.focus();
    if (loadState === 'failed') retryButtonRef.current.focus();
  }, [loadAttempt, loadState]);

  function retryLoading() {
    setLoadState('loading');
    setLoadAttempt((attempt) => attempt + 1);
  }

  async function handleAdd(title) {
    const created = await createTask(title);
    setTasks((current) => [created, ...current]);
    setMissingTask(null);
  }

  async function handleUpdate(task, changes, row) {
    try {
      const updated = await updateTask(task.id, changes);
      setTasks((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMissingTask(null);
    } catch (error) {
      removeIfMissing(error, task, row);
    }
  }

  async function handleDelete(task, row) {
    try {
      await deleteTask(task.id);
      removeFromList(task, row);
      setMissingTask(null);
    } catch (error) {
      removeIfMissing(error, task, row);
    }
  }

  // Any other failure goes back to the row, which shows it.
  function removeIfMissing(error, task, row) {
    if (error.status !== 404) throw error;
    setMissingTask(task);
    removeFromList(task, row);
  }

  function removeFromList(task, row) {
    const shouldMoveFocus = holdsFocus(row);
    const neighbour = row.nextElementSibling ?? row.previousElementSibling;

    flushSync(() => setTasks((current) => current.filter((item) => item.id !== task.id)));

    if (shouldMoveFocus) {
      const target = neighbour?.querySelector('[data-row-focus]') ?? addFieldRef.current;
      target.focus();
    }
  }

  return (
    <main className="app" {...strayClickGuard}>
      <header className="app-header">
        <h1>My tasks</h1>
        <p>Write it down, get it done, tick it off.</p>
      </header>

      <AddTaskForm fieldRef={addFieldRef} disabled={loadState !== 'ready'} onAdd={handleAdd} />

      {missingTask && (
        <p key={missingTask.id} className="notice" role="alert">
          “<span className="notice-title">{missingTask.title}</span>” no longer exists, so it was removed from your list.
        </p>
      )}

      {loadState === 'loading' && (
        <p className="panel loading" role="status">
          <span className="spinner" aria-hidden="true" />
          Loading your tasks…
        </p>
      )}

      {loadState === 'failed' && (
        <div className="panel load-error">
          <div role="alert">
            <h2>We couldn’t load your tasks</h2>
            <p>Something went wrong while fetching your list. Please try again in a moment.</p>
          </div>
          <button ref={retryButtonRef} type="button" className="button button-primary" onClick={retryLoading}>
            Try again
          </button>
        </div>
      )}

      {loadState === 'ready' && (
        <TaskList tasks={tasks} onUpdate={handleUpdate} onDelete={handleDelete} />
      )}
    </main>
  );
}
