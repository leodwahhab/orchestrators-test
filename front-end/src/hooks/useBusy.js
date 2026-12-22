import { useRef, useState } from 'react';

// Runs one async action at a time and ignores calls made meanwhile. The ref
// does the blocking, because state updates too late to stop a double click.
export default function useBusy() {
  const isRunning = useRef(false);
  const [isBusy, setIsBusy] = useState(false);

  async function run(action) {
    if (isRunning.current) {
      return;
    }
    isRunning.current = true;
    setIsBusy(true);
    try {
      await action();
    } finally {
      isRunning.current = false;
      setIsBusy(false);
    }
  }

  return [isBusy, run];
}
