import { StrictMode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createTask, deleteTask, listTasks, updateTask } from './api/tasks';
import App from './App';

jest.mock('./api/tasks');

const MILK = { id: 3, title: 'Buy milk', completed: false };
const BILLS = { id: 2, title: 'Pay bills', completed: true };
const PLANTS = { id: 1, title: 'Water plants', completed: false };

const LONG_TITLE = 'a'.repeat(120);

const button = (name) => screen.getByRole('button', { name });
const checkbox = (name) => screen.getByRole('checkbox', { name });
const addField = () => screen.getByLabelText('What do you need to do?');
const titles = () =>
  screen.queryAllByRole('checkbox').map((box) => box.closest('label').textContent);

// Live regions must carry the role, not just the text, to be announced.
const announced = (role, text) =>
  waitFor(() =>
    expect(
      screen.getAllByRole(role).map((region) => region.textContent)
    ).toContainEqual(expect.stringMatching(text))
  );

const httpError = (status) => Object.assign(new Error('failed'), { status });

function deferred() {
  const result = {};
  result.promise = new Promise((resolve, reject) => {
    Object.assign(result, { resolve, reject });
  });
  return result;
}

async function renderApp(tasks = [MILK, BILLS, PLANTS]) {
  listTasks.mockResolvedValue(tasks);
  render(<App />);
  await screen.findByRole('group', { name: 'Filter tasks' });
}

function addTask(title) {
  userEvent.type(addField(), `${title}{enter}`);
}

function confirmDelete(title) {
  userEvent.click(button(`Delete ${title}`));
  userEvent.click(button(`Confirm delete ${title}`));
}

function rename(title, newTitle) {
  userEvent.click(button(`Edit ${title}`));
  const field = screen.getByLabelText(`Title of ${title}`);
  userEvent.clear(field);
  userEvent.type(field, newTitle);
  return field;
}

beforeEach(() => {
  let nextId = 100;
  const byId = (id) => [MILK, BILLS, PLANTS].find((task) => task.id === id);
  createTask.mockImplementation(async (title) => ({
    id: nextId++,
    title,
    completed: false,
  }));
  updateTask.mockImplementation(async (id, changes) => ({
    ...byId(id),
    ...changes,
  }));
  deleteTask.mockResolvedValue(undefined);
});

describe('loading', () => {
  test('announces loading and shows nothing else until it finishes', async () => {
    const reply = deferred();
    listTasks.mockReturnValue(reply.promise);
    render(<App />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading tasks...');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.queryByText(/left$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();

    await act(async () => reply.resolve([MILK, BILLS]));

    expect(status).toBeInTheDocument();
    expect(status).toBeEmptyDOMElement();
    expect(titles()).toEqual(['Buy milk', 'Pay bills']);
    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(checkbox('Pay bills')).toBeChecked();
  });

  test('offers a retry when loading fails, then focuses the add field', async () => {
    listTasks.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    listTasks.mockResolvedValueOnce([MILK]);
    render(<App />);

    expect(await screen.findByText(/couldn't load your tasks/i)).toBeVisible();
    expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/left$/)).not.toBeInTheDocument();

    userEvent.click(button('Try again'));
    expect(screen.getByRole('status')).toHaveTextContent('Loading tasks...');

    expect(await screen.findByText('Buy milk')).toBeVisible();
    expect(addField()).toHaveFocus();
  });

  test('keeps focus on Try again when the retry fails too', async () => {
    listTasks.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<App />);

    userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Try again' })).toHaveFocus();
  });

  test('ignores the reply of a load that StrictMode replaced', async () => {
    const replaced = deferred();
    listTasks.mockReturnValueOnce(replaced.promise);
    listTasks.mockResolvedValueOnce([MILK]);
    render(
      <StrictMode>
        <App />
      </StrictMode>
    );
    expect(await screen.findByText('Buy milk')).toBeVisible();
    addTask('Call mom');
    expect(await screen.findByText('Call mom')).toBeVisible();

    await act(async () => replaced.resolve([MILK]));

    expect(titles()).toEqual(['Call mom', 'Buy milk']);
  });

  test('shows titles as plain text', async () => {
    await renderApp([{ ...MILK, title: '<b>hi</b>' }]);

    expect(screen.getByText('<b>hi</b>')).toBeVisible();
  });
});

describe('adding', () => {
  test('puts the trimmed task on top, clears the field and keeps focus', async () => {
    await renderApp();

    addTask('  Call mom ');

    expect(await screen.findByText('Call mom')).toBeVisible();
    expect(createTask).toHaveBeenCalledWith('Call mom');
    expect(titles()).toEqual(['Call mom', 'Buy milk', 'Pay bills', 'Water plants']);
    expect(addField()).toHaveValue('');
    expect(addField()).toHaveFocus();
  });

  test('returns focus to the field after using the Add button', async () => {
    await renderApp();

    userEvent.type(addField(), 'Call mom');
    userEvent.click(button('Add'));

    expect(await screen.findByText('Call mom')).toBeVisible();
    expect(addField()).toHaveFocus();
  });

  test.each([
    ['   ', /type a title/i],
    ['a'.repeat(121), /too long/i],
  ])('rejects an invalid title and keeps the text', async (text, message) => {
    await renderApp();

    userEvent.paste(addField(), text);
    userEvent.click(button('Add'));

    await announced('alert', message);
    expect(addField()).toHaveValue(text);
    expect(addField()).toBeInvalid();
    expect(addField()).toHaveAccessibleDescription(message);
    expect(addField()).toHaveFocus();
    expect(createTask).not.toHaveBeenCalled();
  });

  test('creates only one task on a double submission', async () => {
    const reply = deferred();
    createTask.mockReturnValue(reply.promise);
    await renderApp();

    userEvent.type(addField(), 'Call mom{enter}{enter}');
    userEvent.dblClick(button('Add'));
    await act(async () =>
      reply.resolve({ id: 9, title: 'Call mom', completed: false })
    );

    expect(createTask).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText('Call mom')).toHaveLength(1);
  });

  test.each([
    ['click on Add', () => userEvent.click(button('Add'))],
    ['Enter', () => userEvent.type(addField(), '{enter}')],
  ])('ignores a second %s just after the task was added', async (_, repeat) => {
    await renderApp();
    userEvent.type(addField(), 'Call mom');
    userEvent.click(button('Add'));
    expect(await screen.findByText('Call mom')).toBeVisible();

    repeat();

    expect(addField()).toHaveFocus();
    expect(addField()).toBeValid();
    expect(createTask).toHaveBeenCalledTimes(1);
  });

  test('still rejects an empty title some time after adding', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(10000);
    try {
      await renderApp();
      addTask('Call mom');
      expect(await screen.findByText('Call mom')).toBeVisible();

      now.mockReturnValue(11000);
      userEvent.click(button('Add'));

      expect(addField()).toBeInvalid();
    } finally {
      now.mockRestore();
    }
  });

  test('locks the text while saving, without disabling the field', async () => {
    const reply = deferred();
    createTask.mockReturnValue(reply.promise);
    await renderApp();

    addTask('Call mom');
    expect(addField()).toHaveAttribute('readonly');
    expect(addField()).toBeEnabled();
    expect(addField()).toHaveFocus();

    await act(async () =>
      reply.resolve({ id: 9, title: 'Call mom', completed: false })
    );
    expect(addField()).not.toHaveAttribute('readonly');
  });

  test('keeps the text after a failure, so it can be retried', async () => {
    createTask.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await renderApp();

    addTask('Call mom');

    await waitFor(() =>
      expect(addField()).toHaveAccessibleDescription(/couldn't add the task/i)
    );
    expect(addField()).toHaveValue('Call mom');
    expect(titles()).toHaveLength(3);

    userEvent.type(addField(), '{enter}');
    expect(await screen.findByText('Call mom')).toBeVisible();
  });
});

describe('editing', () => {
  test('saves the new title in place with Enter', async () => {
    await renderApp();

    userEvent.click(button('Edit Pay bills'));
    expect(screen.getByLabelText('Title of Pay bills')).toHaveFocus();
    expect(screen.getByLabelText('Title of Pay bills')).toHaveValue('Pay bills');
    userEvent.type(screen.getByLabelText('Title of Pay bills'), ' today{enter}');

    expect(await screen.findByRole('button', { name: 'Edit Pay bills today' })).toHaveFocus();
    expect(updateTask).toHaveBeenCalledWith(2, { title: 'Pay bills today' });
    expect(titles()).toEqual(['Buy milk', 'Pay bills today', 'Water plants']);
    expect(checkbox('Pay bills today')).toBeChecked();
  });

  test('saves with the Save button', async () => {
    await renderApp();

    rename('Buy milk', 'Buy bread');
    userEvent.click(button('Save Buy milk'));

    expect(await screen.findByText('Buy bread')).toBeVisible();
  });

  test.each([
    ['Escape', (field) => userEvent.type(field, '{esc}')],
    ['Cancel', () => userEvent.click(button('Cancel editing Buy milk'))],
  ])('discards the edit with %s', async (_, cancel) => {
    await renderApp();

    cancel(rename('Buy milk', 'Buy bread'));

    expect(titles()).toContain('Buy milk');
    expect(button('Edit Buy milk')).toHaveFocus();
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('rejects an invalid title and stays open', async () => {
    await renderApp();

    const field = rename('Buy milk', '  ');
    userEvent.click(button('Save Buy milk'));

    expect(field).toHaveValue('  ');
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(/type a title/i);
    expect(updateTask).not.toHaveBeenCalled();
  });

  test('keeps the typed text after a failure', async () => {
    updateTask.mockRejectedValueOnce(httpError(500));
    await renderApp();

    const field = rename('Buy milk', 'Buy bread');
    userEvent.type(field, '{enter}');

    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(/couldn't save the new title/i)
    );
    expect(field).toHaveValue('Buy bread');
  });

  test('locks the text and ignores Cancel and Escape while saving', async () => {
    const reply = deferred();
    updateTask.mockReturnValue(reply.promise);
    await renderApp();

    const field = rename('Buy milk', 'Buy bread');
    userEvent.type(field, '{enter}');
    expect(field).toHaveAttribute('readonly');
    userEvent.type(field, '{esc}');
    userEvent.click(button('Cancel editing Buy milk'));
    expect(field).toBeInTheDocument();

    await act(async () => reply.resolve({ ...MILK, title: 'Buy bread' }));
    expect(titles()).toContain('Buy bread');
  });

  test('reports a failure on the page when the filter hid the editor', async () => {
    const reply = deferred();
    updateTask.mockReturnValue(reply.promise);
    await renderApp();

    userEvent.type(rename('Buy milk', 'Buy bread'), '{enter}');
    userEvent.click(button('Completed'));
    await act(async () => reply.reject(httpError(500)));

    await announced('alert', /couldn't rename "Buy milk"/i);
    userEvent.click(button('All'));
    expect(titles()).toContain('Buy milk');
  });

  test('shortens a long title in that message', async () => {
    const reply = deferred();
    updateTask.mockReturnValue(reply.promise);
    await renderApp([{ ...MILK, title: LONG_TITLE }, BILLS]);

    userEvent.type(rename(LONG_TITLE, 'Buy bread'), '{enter}');
    userEvent.click(button('Completed'));
    await act(async () => reply.reject(httpError(500)));

    await announced('alert', /^We couldn't rename "a{20}…"\./);
  });

  test('does not take focus back from a user who moved on', async () => {
    const reply = deferred();
    updateTask.mockReturnValue(reply.promise);
    await renderApp();

    userEvent.type(rename('Buy milk', 'Buy bread'), '{enter}');
    userEvent.click(addField());
    await act(async () => reply.resolve({ ...MILK, title: 'Buy bread' }));

    expect(titles()).toContain('Buy bread');
    expect(addField()).toHaveFocus();
  });
});

describe('completing', () => {
  test('toggles both ways, sending only the completed flag', async () => {
    await renderApp();

    userEvent.click(checkbox('Buy milk'));
    await waitFor(() => expect(checkbox('Buy milk')).toBeChecked());
    expect(updateTask).toHaveBeenLastCalledWith(3, { completed: true });
    expect(checkbox('Buy milk')).toHaveFocus();

    userEvent.click(checkbox('Buy milk'));
    await waitFor(() => expect(checkbox('Buy milk')).not.toBeChecked());
    expect(updateTask).toHaveBeenLastCalledWith(3, { completed: false });
  });

  test('changes only after the server replies, and ignores repeats', async () => {
    const reply = deferred();
    updateTask.mockReturnValue(reply.promise);
    await renderApp();

    userEvent.dblClick(checkbox('Buy milk'));
    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(updateTask).toHaveBeenCalledTimes(1);

    await act(async () => reply.resolve({ ...MILK, completed: true }));
    expect(checkbox('Buy milk')).toBeChecked();
  });

  test.each([
    ['a'.repeat(20), 'a'.repeat(20)],
    ['a'.repeat(21), `${'a'.repeat(20)}…`],
    ['😀'.repeat(120), `${'😀'.repeat(20)}…`],
    ['Call the dentist to move it', 'Call the dentist to…'],
    ['👨‍👩‍👧‍👦'.repeat(21), `${'👨‍👩‍👧‍👦'.repeat(20)}…`],
  ])('quotes %s in a failure as %s', async (title, quoted) => {
    updateTask.mockRejectedValue(httpError(500));
    await renderApp([{ ...MILK, title }]);

    userEvent.click(checkbox(title));

    expect(
      await screen.findByText(
        `We couldn't update "${quoted}". Something went wrong on the server. Please try again.`
      )
    ).toBeVisible();
  });

  test('keeps the last confirmed state after a failure', async () => {
    updateTask.mockRejectedValueOnce(httpError(500));
    await renderApp();

    userEvent.click(checkbox('Buy milk'));

    expect(await screen.findByText(/couldn't update "Buy milk"/i)).toBeVisible();
    expect(checkbox('Buy milk')).not.toBeChecked();

    userEvent.click(checkbox('Buy milk'));
    await waitFor(() => expect(checkbox('Buy milk')).toBeChecked());
    expect(screen.queryByText(/couldn't update/i)).not.toBeInTheDocument();
  });
});

describe('deleting', () => {
  test('asks first, with focus on Cancel', async () => {
    await renderApp();

    userEvent.click(button('Delete Buy milk'));

    expect(button('Cancel deleting Buy milk')).toHaveFocus();
    expect(deleteTask).not.toHaveBeenCalled();
  });

  test.each([
    ['Cancel', () => userEvent.click(button('Cancel deleting Buy milk'))],
    ['Escape', () => userEvent.keyboard('{esc}')],
  ])('changes nothing with %s', async (_, cancel) => {
    await renderApp();

    userEvent.click(button('Delete Buy milk'));
    cancel();

    expect(button('Delete Buy milk')).toHaveFocus();
    expect(titles()).toHaveLength(3);
    expect(deleteTask).not.toHaveBeenCalled();
  });

  test('keeps the task after a failure', async () => {
    deleteTask.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await renderApp();

    confirmDelete('Buy milk');

    await announced('alert', /couldn't delete "Buy milk"/i);
    expect(titles()).toContain('Buy milk');
    expect(button('Confirm delete Buy milk')).toHaveFocus();

    userEvent.click(button('Confirm delete Buy milk'));
    await waitFor(() => expect(titles()).not.toContain('Buy milk'));
  });

  test('shortens a long title in the failure message', async () => {
    deleteTask.mockRejectedValue(httpError(500));
    await renderApp([{ ...MILK, title: LONG_TITLE }]);

    confirmDelete(LONG_TITLE);

    await announced('alert', /^We couldn't delete "a{20}…"\./);
  });

  test('ignores Cancel and Escape while deleting', async () => {
    const reply = deferred();
    deleteTask.mockReturnValue(reply.promise);
    await renderApp();

    confirmDelete('Buy milk');
    userEvent.keyboard('{esc}');
    userEvent.click(button('Cancel deleting Buy milk'));
    expect(button('Confirm delete Buy milk')).toBeInTheDocument();

    await act(async () => reply.resolve());
    expect(titles()).not.toContain('Buy milk');
  });
});

describe('a row hidden and shown again during a request', () => {
  function hideAndShow() {
    userEvent.click(button('Completed'));
    userEvent.click(button('All'));
  }

  test('stays locked until the reply arrives', async () => {
    const reply = deferred();
    updateTask.mockReturnValue(reply.promise);
    await renderApp();

    userEvent.click(checkbox('Buy milk'));
    hideAndShow();
    userEvent.click(button('Edit Buy milk'));
    userEvent.click(checkbox('Buy milk'));

    expect(screen.queryByLabelText('Title of Buy milk')).not.toBeInTheDocument();
    expect(updateTask).toHaveBeenCalledTimes(1);

    await act(async () => reply.resolve({ ...MILK, completed: true }));
    userEvent.click(button('Edit Buy milk'));
    expect(screen.getByLabelText('Title of Buy milk')).toHaveFocus();
  });

  test('does not lock the other rows', async () => {
    updateTask.mockReturnValueOnce(deferred().promise);
    await renderApp();

    userEvent.click(checkbox('Buy milk'));
    userEvent.click(checkbox('Water plants'));

    await waitFor(() => expect(checkbox('Water plants')).toBeChecked());
  });

  test('cannot be deleted twice', async () => {
    const reply = deferred();
    deleteTask.mockReturnValue(reply.promise);
    await renderApp();

    confirmDelete('Buy milk');
    hideAndShow();
    userEvent.click(button('Delete Buy milk'));
    expect(
      screen.queryByRole('button', { name: 'Confirm delete Buy milk' })
    ).not.toBeInTheDocument();

    await act(async () => reply.resolve());
    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect(titles()).toEqual(['Pay bills', 'Water plants']);
  });
});

describe('a task that no longer exists', () => {
  test.each([
    ['toggling', () => userEvent.click(checkbox('Buy milk'))],
    ['deleting', () => confirmDelete('Buy milk')],
    ['editing', () => userEvent.type(rename('Buy milk', 'Bread'), '{enter}')],
  ])('is removed with a message when %s', async (_, change) => {
    updateTask.mockRejectedValue(httpError(404));
    deleteTask.mockRejectedValue(httpError(404));
    await renderApp();

    change();

    expect(
      await screen.findByText(
        'This task no longer exists, so it was removed from the list.'
      )
    ).toBeVisible();
    expect(titles()).toEqual(['Pay bills', 'Water plants']);
    expect(button('Edit Pay bills')).toHaveFocus();
  });
});

describe('focus after a row leaves', () => {
  test('goes to the next row, then the previous one, then the add field', async () => {
    await renderApp();

    confirmDelete('Pay bills');
    await waitFor(() => expect(button('Edit Water plants')).toHaveFocus());

    confirmDelete('Water plants');
    await waitFor(() => expect(button('Edit Buy milk')).toHaveFocus());

    confirmDelete('Buy milk');
    await waitFor(() => expect(addField()).toHaveFocus());
  });

  test('skips rows hidden by the filter', async () => {
    await renderApp();
    userEvent.click(button('Active'));

    confirmDelete('Buy milk');

    await waitFor(() => expect(button('Edit Water plants')).toHaveFocus());
  });

  test('stays put when the user has moved on', async () => {
    const reply = deferred();
    deleteTask.mockReturnValue(reply.promise);
    await renderApp();

    confirmDelete('Buy milk');
    userEvent.click(addField());
    await act(async () => reply.resolve());

    expect(titles()).toHaveLength(2);
    expect(addField()).toHaveFocus();
  });
});

describe('filtering', () => {
  test.each([
    ['All', ['Buy milk', 'Pay bills', 'Water plants']],
    ['Active', ['Buy milk', 'Water plants']],
    ['Completed', ['Pay bills']],
  ])('%s shows its tasks and is marked as selected', async (name, expected) => {
    await renderApp();
    expect(button('All')).toHaveAttribute('aria-pressed', 'true');

    userEvent.click(button(name));

    expect(titles()).toEqual(expected);
    ['All', 'Active', 'Completed'].forEach((other) =>
      expect(button(other)).toHaveAttribute('aria-pressed', String(other === name))
    );
    expect(screen.getByText('2 tasks left')).toBeVisible();
  });

  test.each(['All', 'Active', 'Completed'])(
    'invites the user to add a first task under %s',
    async (name) => {
      await renderApp([]);

      userEvent.click(button(name));

      expect(
        screen.getByText('No tasks yet. Add your first one above.')
      ).toBeVisible();
      expect(screen.getByText('0 tasks left')).toBeVisible();
    }
  );

  test('has its own message when no task matches', async () => {
    await renderApp([MILK]);
    userEvent.click(button('Completed'));
    expect(screen.getByText('No completed tasks yet.')).toBeVisible();
    expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();

    userEvent.click(button('Active'));
    userEvent.click(checkbox('Buy milk'));

    expect(
      await screen.findByText('No active tasks. Everything is done!')
    ).toBeVisible();
    expect(addField()).toHaveFocus();
  });

  test('updates the count after adding, toggling and deleting', async () => {
    await renderApp([MILK]);
    expect(screen.getByText('1 task left')).toBeVisible();

    addTask('Call mom');
    await announced('status', /^2 tasks left$/);

    userEvent.click(checkbox('Buy milk'));
    expect(await screen.findByText('1 task left')).toBeVisible();

    confirmDelete('Call mom');
    expect(await screen.findByText('0 tasks left')).toBeVisible();
  });

  test('a task completed under Active leaves, and focus goes to the next checkbox', async () => {
    await renderApp();
    userEvent.click(button('Active'));

    userEvent.click(checkbox('Buy milk'));

    await waitFor(() => expect(titles()).toEqual(['Water plants']));
    expect(checkbox('Water plants')).toHaveFocus();
  });

  test('a task reopened under Completed leaves, and focus goes to the previous checkbox', async () => {
    await renderApp([{ ...MILK, completed: true }, BILLS]);
    userEvent.click(button('Completed'));

    userEvent.click(checkbox('Pay bills'));

    await waitFor(() => expect(titles()).toEqual(['Buy milk']));
    expect(checkbox('Buy milk')).toHaveFocus();
  });

  test.each([
    ['Completed', 'All'],
    ['Active', 'Active'],
    ['All', 'All'],
  ])('adding under %s ends on %s', async (before, after) => {
    await renderApp();
    userEvent.click(button(before));

    addTask('Call mom');

    expect(await screen.findByText('Call mom')).toBeVisible();
    expect(button(after)).toHaveAttribute('aria-pressed', 'true');
  });

  test.each([
    ['All', 'Completed', 'All'],
    ['Completed', 'Active', 'Active'],
  ])(
    'submitting under %s and moving to %s before the reply ends on %s',
    async (before, during, after) => {
      const reply = deferred();
      createTask.mockReturnValue(reply.promise);
      await renderApp();
      userEvent.click(button(before));

      addTask('Call mom');
      userEvent.click(button(during));
      await act(async () =>
        reply.resolve({ id: 9, title: 'Call mom', completed: false })
      );

      expect(titles()).toContain('Call mom');
      expect(button(after)).toHaveAttribute('aria-pressed', 'true');
    }
  );

  test('a failed add under Completed keeps the filter', async () => {
    createTask.mockRejectedValue(httpError(500));
    await renderApp();
    userEvent.click(button('Completed'));

    addTask('Call mom');

    await waitFor(() => expect(addField()).toBeInvalid());
    expect(button('Completed')).toHaveAttribute('aria-pressed', 'true');
  });

  test('discards an unsaved edit in a row it hides', async () => {
    await renderApp();
    rename('Buy milk', 'Buy bread');

    userEvent.click(button('Completed'));
    userEvent.click(button('All'));

    expect(button('Edit Buy milk')).toBeVisible();
  });
});
