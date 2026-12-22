import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { SETTLE_MS } from './components/TaskList';
import { DOUBLE_CLICK_MS, DOUBLE_CLICK_PX } from './hooks/useDoubleClickGuard';
import {
  ApiError,
  UNREACHABLE_MESSAGE,
  createTask,
  deleteTask,
  fetchTasks,
  updateTask,
} from './api/tasks';

jest.mock('./api/tasks', () => ({
  ...jest.requireActual('./api/tasks'),
  fetchTasks: jest.fn(),
  createTask: jest.fn(),
  updateTask: jest.fn(),
  deleteTask: jest.fn(),
}));

// The test DOM has no layout, so every click is at the same point. A click meant
// for another part of the screen says so, or it is read as a double click.
const ELSEWHERE = { clientX: 300 };
const FURTHER = { clientX: 600 };

const milk = { id: 1, title: 'Buy milk', done: false };
const dog = { id: 2, title: 'Walk the dog', done: true };

// A request the test answers by hand, to look at the screen while it runs.
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function renderWith(tasks) {
  fetchTasks.mockResolvedValueOnce(tasks);
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('New task')).toBeEnabled());
}

const newTask = () => screen.getByLabelText('New task');
const addButton = () => screen.getByRole('button', { name: /add task|adding/i });
const button = (name) => screen.getByRole('button', { name });
const checkbox = (name) => screen.getByRole('checkbox', { name });
const titles = () =>
  within(screen.getByRole('list', { name: 'Tasks' }))
    .queryAllByRole('checkbox')
    .map((box) => box.labels[0].textContent);

describe('loading the list', () => {
  test('shows a loading state, then the saved tasks in order', async () => {
    const request = deferred();
    fetchTasks.mockReturnValueOnce(request.promise);
    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading your tasks');
    expect(newTask()).toBeDisabled();
    expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();

    request.resolve([milk, dog]);

    expect(await screen.findByRole('checkbox', { name: 'Buy milk' })).not.toBeChecked();
    expect(checkbox('Walk the dog')).toBeChecked();
    expect(titles()).toEqual(['Buy milk', 'Walk the dog']);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('shows a friendly message when there are no tasks', async () => {
    await renderWith([]);

    expect(screen.getByText(/no tasks yet/i)).toBeInTheDocument();
  });

  test('a failed load shows an error with Retry, never the empty state', async () => {
    fetchTasks.mockRejectedValueOnce(new ApiError());
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();
    expect(newTask()).toBeDisabled();

    fetchTasks.mockResolvedValueOnce([milk]);
    userEvent.click(button('Retry'));

    expect(await screen.findByRole('checkbox', { name: 'Buy milk' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(newTask()).toHaveFocus();
  });

  test('a failed retry keeps the error and focuses Retry again', async () => {
    fetchTasks.mockRejectedValue(new ApiError());
    render(<App />);

    userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(button('Retry')).toHaveFocus());
    expect(screen.getByRole('alert')).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(fetchTasks).toHaveBeenCalledTimes(2);
  });
});

describe('adding a task', () => {
  test('adds it only after the server confirms, without double adds', async () => {
    await renderWith([]);
    const request = deferred();
    createTask.mockReturnValueOnce(request.promise);

    userEvent.type(newTask(), '  Buy milk  ');
    userEvent.click(addButton());

    expect(newTask()).toBeDisabled();
    expect(addButton()).toBeDisabled();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    userEvent.click(addButton());

    request.resolve(milk);

    expect(await screen.findByRole('checkbox', { name: 'Buy milk' })).toBeInTheDocument();
    expect(createTask).toHaveBeenCalledTimes(1);
    expect(createTask).toHaveBeenCalledWith('Buy milk');
    expect(newTask()).toHaveValue('');
    expect(newTask()).toHaveFocus();
  });

  test('Enter adds the task', async () => {
    await renderWith([]);
    createTask.mockResolvedValueOnce(milk);

    userEvent.type(newTask(), 'Buy milk{enter}');

    expect(await screen.findByRole('checkbox', { name: 'Buy milk' })).toBeInTheDocument();
  });

  test.each(['', '   '])('rejects the blank title "%s" without calling the server', async (text) => {
    await renderWith([]);

    if (text) userEvent.type(newTask(), text);
    userEvent.click(addButton());

    expect(screen.getByRole('alert')).toHaveTextContent('Title is required');
    expect(newTask()).toHaveAttribute('aria-invalid', 'true');
    expect(createTask).not.toHaveBeenCalled();
  });

  test('drops the blank title message once a title is typed', async () => {
    await renderWith([]);
    userEvent.click(addButton());

    userEvent.type(newTask(), ' ');
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required');

    userEvent.type(newTask(), 'B');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(newTask()).not.toHaveAttribute('aria-invalid');
  });

  test.each([
    ['Title must be at most 200 characters', new ApiError('Title must be at most 200 characters', 400)],
    [UNREACHABLE_MESSAGE, new ApiError(UNREACHABLE_MESSAGE, 500)],
  ])('shows "%s" and keeps the typed text', async (message, failure) => {
    await renderWith([]);
    createTask.mockRejectedValueOnce(failure);

    userEvent.type(newTask(), 'Buy milk');
    userEvent.click(addButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(newTask()).toHaveValue('Buy milk');
    expect(newTask()).toBeEnabled();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});

describe('marking done', () => {
  test('changes the box only after the server confirms', async () => {
    await renderWith([milk]);
    const request = deferred();
    updateTask.mockReturnValueOnce(request.promise);

    userEvent.click(checkbox('Buy milk'));

    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(checkbox('Buy milk')).toBeDisabled();
    expect(button('Edit Buy milk')).toBeDisabled();
    expect(button('Delete Buy milk')).toBeDisabled();

    request.resolve({ ...milk, done: true });

    await waitFor(() => expect(checkbox('Buy milk')).toBeChecked());
    expect(checkbox('Buy milk')).toBeEnabled();
    expect(updateTask).toHaveBeenCalledWith(1, { done: true });
  });

  test('can be undone', async () => {
    await renderWith([dog]);
    updateTask.mockResolvedValueOnce({ ...dog, done: false });

    userEvent.click(checkbox('Walk the dog'));

    await waitFor(() => expect(checkbox('Walk the dog')).not.toBeChecked());
    expect(updateTask).toHaveBeenCalledWith(2, { done: false });
  });

  test('shows a title changed elsewhere once the tick is saved', async () => {
    await renderWith([milk]);
    updateTask.mockResolvedValueOnce({ id: 1, title: 'Buy oat milk', done: true });

    userEvent.click(checkbox('Buy milk'));

    expect(await screen.findByRole('checkbox', { name: 'Buy oat milk' })).toBeChecked();
    // Only the tick was sent, so the newer title was not overwritten.
    expect(updateTask).toHaveBeenCalledWith(1, { done: true });
    expect(titles()).toEqual(['Buy oat milk']);
  });

  test('a failure shows an error and leaves the task as it was', async () => {
    await renderWith([milk]);
    updateTask.mockRejectedValueOnce(new ApiError());

    userEvent.click(checkbox('Buy milk'));

    expect(await screen.findByRole('alert')).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(checkbox('Buy milk')).toBeEnabled();
  });

  test('a task that is gone (404) shows a message and reloads the list', async () => {
    await renderWith([milk, dog]);
    updateTask.mockRejectedValueOnce(new ApiError('Task not found', 404));
    fetchTasks.mockResolvedValueOnce([dog]);

    userEvent.click(checkbox('Buy milk'));

    await waitFor(() => expect(titles()).toEqual(['Walk the dog']));
    expect(screen.getByRole('alert')).toHaveTextContent('“Buy milk”: Task not found');
    expect(fetchTasks).toHaveBeenCalledTimes(2);
  });

  test('a failed reload after a 404 offers Retry and keeps the list', async () => {
    await renderWith([milk]);
    updateTask.mockRejectedValueOnce(new ApiError('Task not found', 404));
    fetchTasks.mockRejectedValueOnce(new ApiError());

    userEvent.click(checkbox('Buy milk'));

    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(checkbox('Buy milk')).toBeInTheDocument();
    expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();
  });

  test('a task added while the list reloads is not lost', async () => {
    await renderWith([milk]);
    updateTask.mockRejectedValueOnce(new ApiError('Task not found', 404));
    const staleReload = deferred();
    fetchTasks.mockReturnValueOnce(staleReload.promise).mockResolvedValueOnce([dog]);
    createTask.mockResolvedValueOnce(dog);

    userEvent.click(checkbox('Buy milk'));
    await waitFor(() => expect(fetchTasks).toHaveBeenCalledTimes(2));
    userEvent.type(newTask(), 'Walk the dog{enter}');
    await screen.findByRole('checkbox', { name: 'Walk the dog' });
    staleReload.resolve([]);

    await waitFor(() => expect(titles()).toEqual(['Walk the dog']));
    expect(fetchTasks).toHaveBeenCalledTimes(3);
  });
});

describe('editing a title', () => {
  const openEditor = () => {
    userEvent.click(button('Edit Buy milk'));
    return screen.getByLabelText('New title for Buy milk');
  };

  test('Enter saves and returns focus to Edit', async () => {
    await renderWith([milk]);
    const request = deferred();
    updateTask.mockReturnValueOnce(request.promise);

    const input = openEditor();
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Buy milk');
    userEvent.clear(input);
    userEvent.type(input, 'Buy oat milk{enter}');

    expect(input).toBeDisabled();
    expect(button('Save Buy milk')).toBeDisabled();

    request.resolve({ ...milk, title: 'Buy oat milk' });

    await waitFor(() => expect(button('Edit Buy oat milk')).toHaveFocus());
    expect(checkbox('Buy oat milk')).toBeInTheDocument();
    expect(updateTask).toHaveBeenCalledWith(1, { title: 'Buy oat milk' });
  });

  test('Escape cancels without saving and returns focus to Edit', async () => {
    await renderWith([milk]);

    userEvent.type(openEditor(), ' and eggs{esc}');

    expect(checkbox('Buy milk')).toBeInTheDocument();
    expect(button('Edit Buy milk')).toHaveFocus();
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('saving an unchanged title closes the editor without a request', async () => {
    await renderWith([milk]);

    openEditor();
    userEvent.click(button('Save Buy milk'), ELSEWHERE);

    expect(checkbox('Buy milk')).toBeInTheDocument();
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('rejects a blank title without calling the server', async () => {
    await renderWith([milk]);

    const input = openEditor();
    userEvent.clear(input);
    userEvent.type(input, '   {enter}');

    expect(screen.getByRole('alert')).toHaveTextContent('Title is required');
    expect(input).toHaveFocus();
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('drops the blank title message once a new title is typed', async () => {
    await renderWith([milk]);
    const input = openEditor();
    userEvent.clear(input);
    userEvent.type(input, '{enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required');

    userEvent.type(input, 'B');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a failed save keeps the typed text in the editor', async () => {
    await renderWith([milk]);
    updateTask.mockRejectedValueOnce(new ApiError('Title must be at most 200 characters', 400));

    const input = openEditor();
    userEvent.type(input, ' and eggs{enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('at most 200 characters');
    expect(input).toHaveValue('Buy milk and eggs');
    expect(input).toBeEnabled();
    expect(input).toHaveFocus();

    userEvent.click(button('Cancel editing Buy milk'), ELSEWHERE);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(checkbox('Buy milk')).toBeInTheDocument();
  });
});

describe('deleting a task', () => {
  test('removes it after the server confirms and moves focus to the next task', async () => {
    await renderWith([milk, dog]);
    const request = deferred();
    deleteTask.mockReturnValueOnce(request.promise);

    userEvent.click(button('Delete Buy milk'));

    expect(checkbox('Buy milk')).toBeInTheDocument();
    expect(button('Delete Buy milk')).toBeDisabled();
    userEvent.click(button('Delete Buy milk'));

    request.resolve();

    await waitFor(() => expect(titles()).toEqual(['Walk the dog']));
    expect(checkbox('Walk the dog')).toHaveFocus();
    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect(deleteTask).toHaveBeenCalledWith(1);
  });

  test('deleting the last task shows the empty state and focuses the input', async () => {
    await renderWith([milk]);
    deleteTask.mockResolvedValueOnce();

    userEvent.click(button('Delete Buy milk'));

    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();
    expect(newTask()).toHaveFocus();
  });

  test('a task already gone (404) is removed without an error', async () => {
    await renderWith([milk]);
    deleteTask.mockRejectedValueOnce(new ApiError('Task not found', 404));

    userEvent.click(button('Delete Buy milk'));

    expect(await screen.findByText(/no tasks yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a failure keeps the task and shows an error', async () => {
    await renderWith([milk]);
    deleteTask.mockRejectedValueOnce(new ApiError());

    userEvent.click(button('Delete Buy milk'));

    expect(await screen.findByRole('alert')).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(checkbox('Buy milk')).toBeInTheDocument();
    expect(button('Delete Buy milk')).toBeEnabled();
  });

  test('a second click right after a row disappears deletes nothing else', async () => {
    // Time stands still until the test moves it.
    let now = 1000;
    const clock = jest.spyOn(performance, 'now').mockImplementation(() => now);
    const bread = { id: 3, title: 'Buy bread', done: false };
    await renderWith([milk, dog, bread]);
    deleteTask.mockResolvedValue();

    userEvent.click(button('Delete Buy milk'));
    await waitFor(() => expect(titles()).toEqual(['Walk the dog', 'Buy bread']));
    // Also with the pointer moved, as after a slow answer from the server.
    userEvent.click(button('Delete Walk the dog'), ELSEWHERE);

    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect(button('Delete Walk the dog')).toBeEnabled();

    now += SETTLE_MS;
    userEvent.click(button('Delete Walk the dog'));

    await waitFor(() => expect(titles()).toEqual(['Buy bread']));
    expect(deleteTask).toHaveBeenLastCalledWith(2);
    clock.mockRestore();
  });

  describe('the other controls of a row that has just moved', () => {
    const bread = { id: 3, title: 'Buy bread', done: false };
    let now;
    let clock;

    beforeEach(() => {
      now = 1000;
      clock = jest.spyOn(performance, 'now').mockImplementation(() => now);
      deleteTask.mockResolvedValue();
    });
    afterEach(() => clock.mockRestore());

    async function deleteMilk() {
      userEvent.click(button('Delete Buy milk'));
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Delete Buy milk' })).not.toBeInTheDocument(),
      );
    }

    test.each([
      ['checkbox', () => checkbox('Buy bread')],
      ['title', () => screen.getByText('Buy bread')],
    ])('a click on the %s does not tick the task', async (_name, target) => {
      await renderWith([milk, bread]);
      updateTask.mockResolvedValueOnce({ ...bread, done: true });
      await deleteMilk();

      userEvent.click(target(), ELSEWHERE);

      expect(updateTask).not.toHaveBeenCalled();
      expect(checkbox('Buy bread')).not.toBeChecked();

      now += SETTLE_MS;
      userEvent.click(target());

      await waitFor(() => expect(checkbox('Buy bread')).toBeChecked());
      expect(updateTask).toHaveBeenCalledTimes(1);
    });

    test('a click on Edit does not open the editor', async () => {
      await renderWith([milk, bread]);
      await deleteMilk();

      userEvent.click(button('Edit Buy bread'), ELSEWHERE);

      expect(screen.queryByLabelText('New title for Buy bread')).not.toBeInTheDocument();

      now += SETTLE_MS;
      userEvent.click(button('Edit Buy bread'));

      expect(screen.getByLabelText('New title for Buy bread')).toBeInTheDocument();
    });

    test('clicks on Save and Cancel leave an open editor alone', async () => {
      await renderWith([milk, bread]);
      userEvent.click(button('Edit Buy bread'), FURTHER);
      userEvent.type(screen.getByLabelText('New title for Buy bread'), ' rolls', {
        skipClick: true,
      });
      await deleteMilk();

      userEvent.click(button('Cancel editing Buy bread'), ELSEWHERE);
      userEvent.click(button('Save Buy bread'), FURTHER);

      expect(screen.getByLabelText('New title for Buy bread')).toHaveValue('Buy bread rolls');
      expect(updateTask).not.toHaveBeenCalled();

      now += SETTLE_MS;
      userEvent.click(button('Cancel editing Buy bread'));

      expect(checkbox('Buy bread')).toBeInTheDocument();
    });
  });
});

// The pointer stays still while the screen changes under it.
describe('double clicks', () => {
  const SPOT = { clientX: 100, clientY: 200 };
  let now;
  let clock;

  beforeEach(() => {
    now = 1000;
    clock = jest.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => clock.mockRestore());

  const click = (element, at = SPOT) => userEvent.click(element, at);

  async function cancelAnEdit() {
    await renderWith([milk, dog]);
    click(button('Edit Buy milk'), ELSEWHERE);
    click(button('Cancel editing Buy milk'));
  }

  test('on Cancel does not reach the Delete that takes its place', async () => {
    await cancelAnEdit();
    now += 200;
    click(button('Delete Buy milk'));

    expect(deleteTask).not.toHaveBeenCalled();
    // The second click does not take the focus either.
    expect(button('Edit Buy milk')).toHaveFocus();

    // A third quick click is part of the same burst.
    now += 200;
    click(button('Delete Buy milk'));
    expect(deleteTask).not.toHaveBeenCalled();

    // After a pause, Delete is Delete again.
    deleteTask.mockResolvedValueOnce();
    now += DOUBLE_CLICK_MS;
    click(button('Delete Buy milk'));
    await waitFor(() => expect(titles()).toEqual(['Walk the dog']));
  });

  test('is recognised from the click count when the clicks are slow', async () => {
    await cancelAnEdit();
    now += DOUBLE_CLICK_MS * 2;
    // The computer's double-click setting can be slower than ours.
    fireEvent.mouseDown(button('Delete Buy milk'), { ...SPOT, detail: 2 });
    fireEvent.click(button('Delete Buy milk'), { ...SPOT, detail: 2 });

    expect(deleteTask).not.toHaveBeenCalled();
  });

  test('does not hold back the keyboard', async () => {
    await cancelAnEdit();
    click(button('Delete Buy milk'));
    deleteTask.mockResolvedValueOnce();

    // Enter or Space on a button is a click with no click count.
    fireEvent.click(button('Delete Buy milk'));

    await waitFor(() => expect(titles()).toEqual(['Walk the dog']));
  });

  test('counts both quick clicks on the same control', async () => {
    await renderWith([milk]);
    updateTask
      .mockResolvedValueOnce({ ...milk, done: true })
      .mockResolvedValueOnce({ ...milk, done: false });

    click(checkbox('Buy milk'));
    await waitFor(() => expect(checkbox('Buy milk')).toBeChecked());
    now += 200;
    click(checkbox('Buy milk'));

    await waitFor(() => expect(checkbox('Buy milk')).not.toBeChecked());
    expect(updateTask).toHaveBeenCalledTimes(2);
  });

  test('does not hold back a quick click somewhere else', async () => {
    await cancelAnEdit();
    updateTask.mockResolvedValueOnce({ ...dog, done: false });

    click(checkbox('Walk the dog'), { ...SPOT, clientY: SPOT.clientY + DOUBLE_CLICK_PX + 1 });

    await waitFor(() => expect(checkbox('Walk the dog')).not.toBeChecked());
    expect(updateTask).toHaveBeenCalledWith(2, { done: false });
  });

  test('on Edit does not reach Save or Cancel', async () => {
    await renderWith([milk]);

    click(button('Edit Buy milk'));
    click(button('Cancel editing Buy milk'));
    click(button('Save Buy milk'));

    expect(screen.getByLabelText('New title for Buy milk')).toHaveFocus();
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('on Save with an unchanged title does not reopen the editor', async () => {
    await renderWith([milk]);
    click(button('Edit Buy milk'), ELSEWHERE);

    click(button('Save Buy milk'));
    click(button('Edit Buy milk'));

    expect(screen.queryByLabelText('New title for Buy milk')).not.toBeInTheDocument();
  });

  test('on Save does not reach Delete once the server has answered', async () => {
    await renderWith([milk]);
    updateTask.mockResolvedValueOnce({ ...milk, title: 'Buy milk and eggs' });
    click(button('Edit Buy milk'), ELSEWHERE);
    userEvent.type(screen.getByLabelText('New title for Buy milk'), ' and eggs', { skipClick: true });

    click(button('Save Buy milk'));
    await waitFor(() => expect(button('Delete Buy milk and eggs')).toBeEnabled());
    click(button('Delete Buy milk and eggs'));

    expect(deleteTask).not.toHaveBeenCalled();
  });

  test('on Retry does not reach the list that appears', async () => {
    fetchTasks.mockRejectedValueOnce(new ApiError()).mockResolvedValueOnce([milk]);
    render(<App />);

    click(await screen.findByRole('button', { name: 'Retry' }));
    await screen.findByRole('checkbox', { name: 'Buy milk' });
    click(checkbox('Buy milk'));
    click(screen.getByText('Buy milk'));
    click(button('Edit Buy milk'));
    click(button('Delete Buy milk'));

    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(updateTask).not.toHaveBeenCalled();
    expect(deleteTask).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('New title for Buy milk')).not.toBeInTheDocument();
  });
});
