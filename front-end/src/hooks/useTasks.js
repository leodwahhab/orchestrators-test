import { useCallback, useEffect, useRef, useState } from 'react';
import { createTask, deleteTask, fetchTasks, updateTask } from '../api/tasks';

const replace = (tasks, saved) => tasks.map((task) => (task.id === saved.id ? saved : task));

// A reload may already contain a task whose POST has not answered yet.
const upsert = (tasks, saved) =>
  tasks.some((task) => task.id === saved.id) ? replace(tasks, saved) : [...tasks, saved];

// Holds the server's list. It changes only after the server confirms.
export function useTasks() {
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const latestLoad = useRef(0);
  const changes = useRef(0);

  const apply = useCallback((change) => {
    changes.current += 1;
    setTasks(change);
  }, []);

  const load = useCallback(async () => {
    latestLoad.current += 1;
    const thisLoad = latestLoad.current;
    setLoading(true);
    setLoadError('');
    try {
      let list;
      let changesBefore;
      // Fetch again if a task was saved while this list was on its way.
      do {
        changesBefore = changes.current;
        list = await fetchTasks();
      } while (changesBefore !== changes.current && thisLoad === latestLoad.current);
      if (thisLoad !== latestLoad.current) return;
      setTasks(list);
      setLoaded(true);
    } catch (error) {
      if (thisLoad !== latestLoad.current) return;
      setLoadError(error.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // No answer to a change: it may be saved all the same, so ask what the server
  // has now. The error still reaches the form or row that sent it.
  const recheck = useCallback(
    (error) => {
      if (error.unsure) load();
      throw error;
    },
    [load],
  );

  const add = useCallback(
    async (title) => {
      setNotice('');
      const saved = await createTask(title).catch(recheck);
      apply((current) => upsert(current, saved));
    },
    [apply, recheck],
  );

  const update = useCallback(
    async (task, changesToSave) => {
      setNotice('');
      try {
        const saved = await updateTask({ ...task, ...changesToSave }).catch(recheck);
        apply((current) => replace(current, saved));
      } catch (error) {
        if (error.status !== 404) throw error;
        // The row is about to disappear, so the message lives above the list.
        setNotice(`“${task.title}”: ${error.message}`);
        load();
      }
    },
    [apply, load, recheck],
  );

  const remove = useCallback(
    async (id) => {
      setNotice('');
      try {
        await deleteTask(id).catch(recheck);
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      apply((current) => current.filter((task) => task.id !== id));
    },
    [apply, recheck],
  );

  return { tasks, loaded, loading, loadError, notice, load, add, update, remove };
}
