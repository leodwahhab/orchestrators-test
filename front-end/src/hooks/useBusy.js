import { useRef, useState } from 'react';

// Runs one async action per key at a time and ignores calls made meanwhile.
// The ref does the blocking, because state updates too late to stop a double
// click.
export default function useBusy() {
  const running = useRef(new Set());
  const [busyKeys, setBusyKeys] = useState([]);

  const isBusy = (key) => busyKeys.includes(key);

  async function runOnce(key, action) {
    if (running.current.has(key)) {
      return;
    }
    running.current.add(key);
    setBusyKeys([...running.current]);
    try {
      await action();
    } finally {
      running.current.delete(key);
      setBusyKeys([...running.current]);
    }
  }

  return { isBusy, runOnce };
}
