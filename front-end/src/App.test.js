import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { deferred, jsonResponse, problem, proxyError } from './testApi';

const milk = { id: 3, title: 'Buy milk', completed: false };
const bills = { id: 2, title: 'Pay bills', completed: true };
const plants = { id: 1, title: 'Water plants', completed: false };

beforeEach(() => {
  global.fetch = jest.fn();
  // jsdom has no layout and clicks at (0, 0). Keep controls away from there, so
  // that clicks in quick succession do not look like double clicks.
  placeControls({ left: 1000, right: 1100, top: 1000, bottom: 1044 });
});

function placeControls(area) {
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(area);
}

const button = (name) => screen.getByRole('button', { name });
const checkbox = (title) => screen.getByRole('checkbox', { name: `Completed: ${title}` });
const addField = () => screen.getByLabelText('What do you need to do?');
const editField = (title) => screen.getByLabelText(`Title of ${title}`);
const shownTitles = () =>
  screen.queryAllByRole('listitem').map((row) => within(row).getByText(/\S/, { selector: 'span' }).textContent);
const alerts = () => screen.queryAllByRole('alert').map((alert) => alert.textContent);
const lastBody = () => JSON.parse(fetch.mock.calls[fetch.mock.calls.length - 1][1].body);

/** Renders the app with a loaded list; later requests get `responses` in order. */
async function renderWith(tasks, ...responses) {
  fetch.mockResolvedValueOnce(jsonResponse(200, tasks));
  responses.forEach((response) => fetch.mockReturnValueOnce(Promise.resolve(response)));
  render(<App />);
  await waitFor(() => expect(addField()).toBeEnabled());
  fetch.mockClear();
}

describe('viewing tasks', () => {
  test('shows a loading state, and allows adding only once the list has loaded', async () => {
    const response = deferred();
    fetch.mockReturnValueOnce(response.promise);
    render(<App />);

    expect(screen.getByText('Loading your tasks…')).toBeInTheDocument();
    expect(screen.queryByText('Nothing to do yet')).not.toBeInTheDocument();
    expect(addField()).toBeDisabled();
    expect(button('Add')).toBeDisabled();

    await act(async () => response.resolve(jsonResponse(200, [milk, bills])));

    expect(shownTitles()).toEqual(['Buy milk', 'Pay bills']);
    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(checkbox('Pay bills')).toBeChecked();
    expect(screen.queryByText('Loading your tasks…')).not.toBeInTheDocument();
    expect(addField()).toBeEnabled();
  });

  test('invites the user to add a first task when there are none', async () => {
    await renderWith([]);
    expect(screen.getByText('Nothing to do yet')).toBeInTheDocument();
  });

  test('shows titles as plain text', async () => {
    await renderWith([{ ...milk, title: '<b>Olá</b> 🎉' }]);
    expect(shownTitles()).toEqual(['<b>Olá</b> 🎉']);
  });

  test('can retry after failing to load, keeping focus somewhere useful', async () => {
    fetch
      .mockResolvedValueOnce(proxyError())
      .mockResolvedValueOnce(proxyError())
      .mockResolvedValueOnce(jsonResponse(200, [milk]));
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t load your tasks');
    expect(screen.queryByText('Nothing to do yet')).not.toBeInTheDocument();
    expect(addField()).toBeDisabled();

    userEvent.click(button('Try again'));
    expect(screen.getByText('Loading your tasks…')).toBeInTheDocument();
    await waitFor(() => expect(button('Try again')).toHaveFocus());

    userEvent.click(button('Try again'));
    expect(await screen.findByText('Buy milk')).toBeInTheDocument();
    expect(addField()).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('double-clicking', () => {
  const underPointer = { left: 0, right: 100, top: 0, bottom: 44 };

  test('does not toggle a task whose title takes the place of its buttons', async () => {
    await renderWith([milk]);
    placeControls(underPointer);
    userEvent.click(button('Delete Buy milk'));
    userEvent.click(screen.getByText('Buy milk'));

    expect(fetch).not.toHaveBeenCalled();
    expect(checkbox('Buy milk')).not.toBeChecked();
  });

  test('does not act on the task that takes the place of a deleted one', async () => {
    await renderWith([milk, plants], { ok: true, status: 204 });
    userEvent.click(button('Delete Buy milk'));
    placeControls(underPointer);
    userEvent.click(button('Confirm delete Buy milk'));
    await waitFor(() => expect(button('Delete Water plants')).toHaveFocus());

    userEvent.click(checkbox('Water plants'));
    userEvent.click(button('Edit Water plants'));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(shownTitles()).toEqual(['Water plants']);
  });

  test('still accepts fast clicks on the same control', async () => {
    await renderWith([milk], jsonResponse(200, { ...milk, completed: true }), jsonResponse(200, milk));
    placeControls(underPointer);
    userEvent.click(checkbox('Buy milk'));
    await waitFor(() => expect(checkbox('Buy milk')).toBeChecked());
    userEvent.click(checkbox('Buy milk'));
    await waitFor(() => expect(checkbox('Buy milk')).not.toBeChecked());
  });

  test('still accepts keyboard and assistive-technology activation', async () => {
    await renderWith([milk]);
    placeControls(underPointer);
    userEvent.click(button('Edit Buy milk'));
    // Like a real key press or accessibility action, element.click() has detail 0.
    act(() => button('Cancel editing Buy milk').click());
    expect(button('Edit Buy milk')).toHaveFocus();
  });
});

describe('adding a task', () => {
  test('puts the trimmed task on top, clears the field and keeps focus in it', async () => {
    await renderWith([bills], jsonResponse(201, milk));
    userEvent.type(addField(), '  Buy milk {enter}');

    await waitFor(() => expect(shownTitles()).toEqual(['Buy milk', 'Pay bills']));
    expect(lastBody()).toEqual({ title: 'Buy milk' });
    expect(checkbox('Buy milk')).not.toBeChecked();
    expect(addField()).toHaveValue('');
    expect(addField()).toHaveFocus();
  });

  test('returns focus to the field after using the Add button', async () => {
    await renderWith([], jsonResponse(201, milk));
    userEvent.type(addField(), 'Buy milk');
    userEvent.click(button('Add'));
    await screen.findByText('Buy milk');
    expect(addField()).toHaveFocus();
  });

  test('accepts a title that already exists', async () => {
    await renderWith([milk], jsonResponse(201, { ...milk, id: 4 }));
    userEvent.type(addField(), 'Buy milk{enter}');
    await waitFor(() => expect(shownTitles()).toEqual(['Buy milk', 'Buy milk']));
  });

  test.each([
    ['blank', '   ', /write a title/i],
    ['too long', 'a'.repeat(121), /at most 120 characters/i],
  ])('rejects a %s title without calling the API', async (_, title, message) => {
    await renderWith([]);
    fireEvent.change(addField(), { target: { value: title } });
    userEvent.click(button('Add'));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(addField()).toHaveAccessibleDescription(message);
    expect(addField()).toBeInvalid();
    expect(addField()).toHaveValue(title);
    expect(addField()).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('creates one task when submitted twice, and locks the field while saving', async () => {
    const response = deferred();
    await renderWith([], response.promise);
    userEvent.type(addField(), 'Buy milk');
    // One act, so that both events fire before React renders again.
    act(() => {
      button('Add').click();
      button('Add').click();
    });
    userEvent.type(addField(), '{enter}');

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(addField()).toHaveAttribute('readonly');
    expect(shownTitles()).toEqual([]);

    await act(async () => response.resolve(jsonResponse(201, milk)));
    expect(shownTitles()).toEqual(['Buy milk']);
    expect(addField()).not.toHaveAttribute('readonly');
  });

  test('ignores a second submit that arrives as the first save finishes', async () => {
    const response = deferred();
    await renderWith([], response.promise);
    userEvent.type(addField(), 'Buy milk{enter}');

    // Outside act, React renders on its own schedule, as in a browser. Submit on
    // every microtask after the response, so one falls right after the save.
    global.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      response.resolve(jsonResponse(201, milk));
      for (let i = 0; i < 50; i += 1) {
        await Promise.resolve();
        fireEvent.submit(addField());
      }
    } finally {
      global.IS_REACT_ACT_ENVIRONMENT = true;
    }

    await waitFor(() => expect(shownTitles()).toEqual(['Buy milk']));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('does not take focus back from a user who moved on while saving', async () => {
    const response = deferred();
    await renderWith([bills], response.promise);
    userEvent.type(addField(), 'Buy milk{enter}');
    checkbox('Pay bills').focus();
    await act(async () => response.resolve(jsonResponse(201, milk)));
    expect(checkbox('Pay bills')).toHaveFocus();
  });

  test.each([
    ['the API is down', () => Promise.resolve(proxyError()), /couldn’t save this task/i],
    ['there is no response', () => Promise.reject(new TypeError('x')), /couldn’t save this task/i],
    ['the API rejects the title', () => Promise.resolve(problem(400, 'Not that.')), 'Not that.'],
    ['the API breaks', () => Promise.resolve(problem(500, 'Oops.')), /couldn’t save this task/i],
  ])('keeps the text when %s', async (_, respond, message) => {
    await renderWith([bills]);
    fetch.mockImplementationOnce(respond);
    userEvent.type(addField(), 'Buy milk{enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(addField()).toHaveValue('Buy milk');
    expect(shownTitles()).toEqual(['Pay bills']);
  });
});

describe('completing a task', () => {
  test('toggles in place, only after the API confirms', async () => {
    const response = deferred();
    await renderWith([milk, bills], response.promise);
    userEvent.click(checkbox('Buy milk'));
    expect(checkbox('Buy milk')).not.toBeChecked();
    userEvent.click(checkbox('Buy milk'));
    expect(fetch).toHaveBeenCalledTimes(1);

    await act(async () => response.resolve(jsonResponse(200, { ...milk, completed: true })));
    expect(checkbox('Buy milk')).toBeChecked();
    expect(shownTitles()).toEqual(['Buy milk', 'Pay bills']);
    expect(fetch).toHaveBeenCalledWith('/api/tasks/3', expect.objectContaining({ method: 'PATCH' }));
    expect(lastBody()).toEqual({ completed: true });
  });

  test('reopens a completed task', async () => {
    await renderWith([bills], jsonResponse(200, { ...bills, completed: false }));
    userEvent.click(checkbox('Pay bills'));
    await waitFor(() => expect(checkbox('Pay bills')).not.toBeChecked());
    expect(lastBody()).toEqual({ completed: false });
  });

  test('reports a failure in the row and leaves the status unchanged', async () => {
    await renderWith([milk, bills], proxyError());
    userEvent.click(checkbox('Buy milk'));
    const [milkRow] = screen.getAllByRole('listitem');
    expect(await within(milkRow).findByRole('alert')).toHaveTextContent(/couldn’t update/i);
    expect(checkbox('Buy milk')).not.toBeChecked();
  });
});

describe('editing a task', () => {
  test('saves with Enter and returns focus to the Edit button', async () => {
    await renderWith([milk, bills], jsonResponse(200, { ...bills, title: 'Pay rent' }));
    userEvent.click(button('Edit Pay bills'));
    expect(editField('Pay bills')).toHaveValue('Pay bills');
    expect(editField('Pay bills')).toHaveFocus();

    userEvent.clear(editField('Pay bills'));
    userEvent.type(editField('Pay bills'), ' Pay rent {enter}');

    await waitFor(() => expect(button('Edit Pay rent')).toHaveFocus());
    expect(lastBody()).toEqual({ title: 'Pay rent' });
    expect(checkbox('Pay rent')).toBeChecked();
    expect(shownTitles()).toEqual(['Buy milk', 'Pay rent']);
  });

  test.each([
    ['Escape', () => userEvent.keyboard('{esc}')],
    ['Cancel', () => userEvent.click(button('Cancel editing Buy milk'))],
  ])('restores the title with %s', async (_, cancel) => {
    await renderWith([milk]);
    userEvent.click(button('Edit Buy milk'));
    userEvent.type(editField('Buy milk'), ' and eggs');
    cancel();

    expect(shownTitles()).toEqual(['Buy milk']);
    expect(button('Edit Buy milk')).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();

    userEvent.click(button('Edit Buy milk'));
    expect(editField('Buy milk')).toHaveValue('Buy milk');
  });

  test.each([
    ['blank', '  ', /write a title/i],
    ['too long', 'a'.repeat(121), /at most 120 characters/i],
  ])('stays open for a %s title', async (_, title, message) => {
    await renderWith([milk]);
    userEvent.click(button('Edit Buy milk'));
    fireEvent.change(editField('Buy milk'), { target: { value: title } });
    userEvent.click(button('Save Buy milk'));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(editField('Buy milk')).toHaveAccessibleDescription(message);
    expect(editField('Buy milk')).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('can be cancelled with Escape after a failure, even if clicking did not focus Save', async () => {
    await renderWith([milk], proxyError());
    userEvent.click(button('Edit Buy milk'));
    editField('Buy milk').blur();
    fireEvent.click(button('Save Buy milk'));
    await screen.findByRole('alert');
    userEvent.keyboard('{esc}');
    expect(button('Edit Buy milk')).toHaveFocus();
  });

  test('ignores Save, Cancel and Escape while saving, and keeps the text after a failure', async () => {
    const response = deferred();
    await renderWith([milk], response.promise);
    userEvent.click(button('Edit Buy milk'));
    userEvent.type(editField('Buy milk'), ' now{enter}{enter}{esc}');
    userEvent.click(button('Cancel editing Buy milk'));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(editField('Buy milk')).toHaveAttribute('readonly');

    await act(async () => response.resolve(proxyError()));
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t save your change/i);
    expect(editField('Buy milk')).toHaveValue('Buy milk now');
    expect(editField('Buy milk')).not.toHaveAttribute('readonly');
  });

  test.each([
    [400, 'Not that.'],
    [500, /couldn’t save your change/i],
  ])('explains a %i, using the API detail only for a 400', async (status, message) => {
    await renderWith([milk], problem(status, 'Not that.'));
    userEvent.click(button('Edit Buy milk'));
    userEvent.type(editField('Buy milk'), '{enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  test('does not take focus back from a user who moved on while saving', async () => {
    const response = deferred();
    await renderWith([milk], response.promise);
    userEvent.click(button('Edit Buy milk'));
    userEvent.type(editField('Buy milk'), '{enter}');
    addField().focus();
    await act(async () => response.resolve(jsonResponse(200, milk)));
    expect(button('Edit Buy milk')).toBeInTheDocument();
    expect(addField()).toHaveFocus();
  });
});

describe('deleting a task', () => {
  const deleteTask = (title) => {
    userEvent.click(button(`Delete ${title}`));
    userEvent.click(button(`Confirm delete ${title}`));
  };
  const noContent = { ok: true, status: 204 };

  test.each([
    ['Escape', () => userEvent.keyboard('{esc}')],
    ['Cancel', () => userEvent.click(button('Cancel deleting Buy milk'))],
  ])('asks first, and changes nothing on %s', async (_, cancel) => {
    await renderWith([milk]);
    userEvent.click(button('Delete Buy milk'));
    expect(screen.getByRole('group', { name: 'Delete this task?' })).toBeInTheDocument();
    expect(button('Cancel deleting Buy milk')).toHaveFocus();
    cancel();
    expect(button('Delete Buy milk')).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  test('moves focus to the next task, then the previous one, then the add field', async () => {
    await renderWith([milk, bills, plants], noContent, noContent, noContent);

    deleteTask('Pay bills');
    await waitFor(() => expect(button('Delete Water plants')).toHaveFocus());
    expect(fetch).toHaveBeenCalledWith('/api/tasks/2', { method: 'DELETE' });
    expect(shownTitles()).toEqual(['Buy milk', 'Water plants']);

    deleteTask('Water plants');
    await waitFor(() => expect(button('Delete Buy milk')).toHaveFocus());

    deleteTask('Buy milk');
    expect(await screen.findByText('Nothing to do yet')).toBeInTheDocument();
    expect(addField()).toHaveFocus();
  });

  test.each([
    ['edited', 'Edit Pay bills', () => editField('Pay bills')],
    ['confirmed for deletion', 'Delete Pay bills', () => button('Cancel deleting Pay bills')],
  ])('moves focus into a neighbour that is being %s', async (_, open, getTarget) => {
    await renderWith([milk, bills], noContent);
    userEvent.click(button(open));
    deleteTask('Buy milk');
    await waitFor(() => expect(screen.queryByText('Buy milk')).not.toBeInTheDocument());
    expect(getTarget()).toHaveFocus();
  });

  test('does not take focus from a user who moved on', async () => {
    const response = deferred();
    await renderWith([milk, bills], response.promise);
    deleteTask('Buy milk');
    userEvent.click(addField());
    await act(async () => response.resolve(noContent));
    expect(shownTitles()).toEqual(['Pay bills']);
    expect(addField()).toHaveFocus();
  });

  test('can be cancelled with Escape after a failure, even if clicking did not focus the button', async () => {
    await renderWith([milk], proxyError());
    userEvent.click(button('Delete Buy milk'));
    // WebKit takes focus away from Cancel and does not focus the clicked button.
    button('Cancel deleting Buy milk').blur();
    fireEvent.click(button('Confirm delete Buy milk'));
    await screen.findByRole('alert');
    userEvent.keyboard('{esc}');
    expect(button('Delete Buy milk')).toHaveFocus();
  });

  test('keeps the task after a failure and allows trying again', async () => {
    await renderWith([milk, bills], proxyError(), noContent);
    deleteTask('Buy milk');
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn’t delete/i);
    expect(shownTitles()).toEqual(['Buy milk', 'Pay bills']);

    userEvent.click(button('Confirm delete Buy milk'));
    await waitFor(() => expect(shownTitles()).toEqual(['Pay bills']));
  });
});

describe('a task that no longer exists', () => {
  test.each([
    ['completing', () => userEvent.click(checkbox('Buy milk'))],
    [
      'editing',
      () => {
        userEvent.click(button('Edit Buy milk'));
        userEvent.type(editField('Buy milk'), ' now{enter}');
      },
    ],
    [
      'deleting',
      () => {
        userEvent.click(button('Delete Buy milk'));
        userEvent.click(button('Confirm delete Buy milk'));
      },
    ],
  ])('is removed with a lasting message when %s it', async (_, action) => {
    await renderWith(
      [milk, bills],
      problem(404, 'Task not found.'),
      proxyError(),
      jsonResponse(200, { ...bills, completed: false })
    );
    action();

    const message = '“Buy milk” no longer exists, so it was removed from your list.';
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(shownTitles()).toEqual(['Pay bills']);
    expect(button('Delete Pay bills')).toHaveFocus();

    // A failed action keeps the message; the next successful one clears it.
    userEvent.click(checkbox('Pay bills'));
    expect(await screen.findByText(/couldn’t update/i)).toBeInTheDocument();
    expect(alerts()).toContain(message);
    userEvent.click(checkbox('Pay bills'));
    await waitFor(() => expect(alerts()).toEqual([]));
  });

  test.each([
    [
      'adding',
      jsonResponse(201, plants),
      () => userEvent.type(addField(), 'Water plants{enter}'),
      ['Water plants', 'Pay bills'],
    ],
    [
      'deleting',
      { ok: true, status: 204 },
      () => {
        userEvent.click(button('Delete Pay bills'));
        userEvent.click(button('Confirm delete Pay bills'));
      },
      [],
    ],
  ])('stops being mentioned after %s another task', async (_, response, action, titles) => {
    await renderWith([milk, bills], problem(404, 'Task not found.'), response);
    userEvent.click(checkbox('Buy milk'));
    await screen.findByRole('alert');
    action();
    await waitFor(() => expect(shownTitles()).toEqual(titles));
    expect(alerts()).toEqual([]);
  });
});
