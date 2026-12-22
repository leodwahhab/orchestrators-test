import { useEffect, useState } from 'react';
import { createTask, deleteTask, listTasks, updateTask } from '../api/tasks';

export default function useTasks() {
  const [tasks, setTasks] = useState([]);
  const [loadStatus, setLoadStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // StrictMode loads twice in development. Without this flag, the second
    // reply could overwrite a task added after the first one.
    let isCurrent = true;
    listTasks().then(
      (loaded) => {
        if (isCurrent) {
          setTasks(loaded);
          setLoadStatus('ready');
        }
      },
      () => {
        if (isCurrent) {
          setLoadStatus('error');
        }
      }
    );
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  function reload() {
    setLoadStatus('loading');
    setAttempt((current) => current + 1);
  }

  const discard = (id) =>
    setTasks((current) => current.filter((task) => task.id !== id));

  async function discardIfGone(id, request) {
    try {
      return await request;
    } catch (error) {
      if (error.status === 404) {
        discard(id);
      }
      throw error;
    }
  }

  async function add(title) {
    const created = await createTask(title);
    setTasks((current) => [created, ...current]);
  }

  async function update(id, changes) {
    const updated = await discardIfGone(id, updateTask(id, changes));
    setTasks((current) =>
      current.map((task) => (task.id === id ? updated : task))
    );
  }

  async function remove(id) {
    await discardIfGone(id, deleteTask(id));
    discard(id);
  }

  return { tasks, loadStatus, reload, add, update, remove };
}
