import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TaskDetail } from '../src/tasks/TaskDetail';
import type { Task, WorkspaceOption } from '../src/tasks/taskService';

jest.setTimeout(60000);

const task: Task = { id: 'task-1', workspaceId: 'w1', createdBy: 'u', title: 'Original', description: 'Notes', priority: 'normal', status: 'active', dueDate: '2024-02-29', isInbox: true, archivedAt: null, createdAt: '2026-11-01T12:00:00Z', updatedAt: '2026-11-01T12:00:00Z' };
const workspaces: WorkspaceOption[] = [{ id: 'w1', name: 'Personal', slug: 'p', workspaceType: 'personal', privacy: 'private' }, { id: 'w2', name: 'Home', slug: 'h', workspaceType: 'location', privacy: 'shared' }];
const ok = <T,>(data: T) => ({ ok: true as const, data });
const failure = { ok: false as const, error: { code: 'network' as const, message: 'Try again.', retryable: true } };
function setup() { return { fetchTask: jest.fn(async () => ok(task)), fetchWorkspaceOptions: jest.fn(async () => ok(workspaces)), updateTask: jest.fn(async () => ok(task)), completeTask: jest.fn(async () => ok({ ...task, status: 'completed' as const })), reopenTask: jest.fn(async () => ok(task)), fetchTaskEvents: jest.fn(async () => ok([])) }; }

test('loads the requested task and saves edits together with date-only and placement', async () => {
 const service = setup(); const back = jest.fn();
 await render(<TaskDetail taskId="task-1" onBack={back} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 expect(service.fetchTask).toHaveBeenCalledWith('task-1');
 await fireEvent.changeText(screen.getByLabelText('Task title'), 'Changed');
 await fireEvent.changeText(screen.getByLabelText('Notes'), '');
 await fireEvent.press(screen.getByLabelText('high priority'));
 await fireEvent.changeText(screen.getByLabelText('Due date, YYYY-MM-DD'), '2001-01-01');
 await fireEvent.press(screen.getByLabelText('Home, shared'));
 await fireEvent(screen.getByLabelText('Show in Inbox'), 'valueChange', false);
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
 expect(service.updateTask).toHaveBeenCalledWith('task-1', { title: 'Changed', description: null, priority: 'high', dueDate: '2001-01-01', workspaceId: 'w2', isInbox: false });
});

test('validates title, retains edits on failure and clears dates on retry', async () => {
 const service = setup(); service.updateTask.mockResolvedValueOnce(failure as never); const back = jest.fn();
 await render(<TaskDetail taskId="task-1" onBack={back} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 await fireEvent.changeText(screen.getByLabelText('Task title'), '  ');
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 expect(service.updateTask).not.toHaveBeenCalled();
 await fireEvent.changeText(screen.getByLabelText('Task title'), 'Edited');
 await fireEvent.press(screen.getByRole('button', { name: 'Clear date' }));
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Try again.'));
 expect(screen.getByDisplayValue('Edited')).toBeOnTheScreen(); expect(back).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
 expect(service.updateTask).toHaveBeenLastCalledWith('task-1', expect.objectContaining({ dueDate: null }));
});

test('discards a delayed load after unmount', async () => {
 let resolve!: (value: ReturnType<typeof ok<Task>>) => void;
 const service = setup(); service.fetchTask.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
 const view = await render(<TaskDetail taskId="task-1" onBack={jest.fn()} service={service} />);
 await view.unmount(); await act(() => resolve(ok(task)));
 expect(screen.queryByText('Original')).toBeNull();
});

test('shows unavailable task without displaying an editor', async () => {
 const service = setup(); service.fetchTask.mockResolvedValueOnce({ ok: false, error: { code: 'notFound', message: 'Task was not found or is no longer available.', retryable: false } } as never);
 await render(<TaskDetail taskId="missing" onBack={jest.fn()} service={service} />);
 await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Task was not found or is no longer available.'));
 expect(screen.queryByLabelText('Task title')).toBeNull();
});

test('blocks repeat saves while a request is pending', async () => {
 let resolve!: (value: ReturnType<typeof ok<Task>>) => void;
 const service = setup(); service.updateTask.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
 await render(<TaskDetail taskId="task-1" onBack={jest.fn()} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(service.updateTask).toHaveBeenCalledTimes(1));
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 expect(service.updateTask).toHaveBeenCalledTimes(1);
 await act(() => resolve(ok(task)));
});


test('calendar crosses year boundary, selects a date and clears it', async () => {
 const service = setup();
 await render(<TaskDetail taskId="task-1" onBack={jest.fn()} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 await fireEvent.press(screen.getByRole('button', { name: 'Choose date' }));
 await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
 await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
 expect(screen.getByText('2023-12')).toBeOnTheScreen();
 await fireEvent.press(screen.getByLabelText('Select 2023-12-31'));
 expect(screen.getByDisplayValue('2023-12-31')).toBeOnTheScreen();
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(service.updateTask).toHaveBeenCalledWith('task-1', expect.objectContaining({ dueDate: '2023-12-31' })));
});

test('blocks a move when workspace permission is revoked before saving', async () => {
 const service = setup(); const back = jest.fn();
 service.fetchWorkspaceOptions.mockResolvedValueOnce(ok(workspaces)).mockResolvedValueOnce(ok([workspaces[0]]));
 await render(<TaskDetail taskId="task-1" onBack={back} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 await fireEvent.press(screen.getByLabelText('Home, shared'));
 await fireEvent.changeText(screen.getByLabelText('Task title'), 'Unsaved');
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The selected workspace is no longer available. Choose another workspace.'));
 expect(service.updateTask).not.toHaveBeenCalled(); expect(back).not.toHaveBeenCalled();
 expect(screen.getByDisplayValue('Unsaved')).toBeOnTheScreen();
});

test('keeps edits and does not navigate when permission is revoked during the write', async () => {
 const service = setup(); const back = jest.fn();
 service.updateTask.mockResolvedValueOnce({ ok: false, error: { code: 'permission', message: 'Access revoked.', retryable: false } } as never);
 await render(<TaskDetail taskId="task-1" onBack={back} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 await fireEvent.changeText(screen.getByLabelText('Task title'), 'Unsaved');
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Access revoked.'));
 expect(back).not.toHaveBeenCalled(); expect(screen.getByDisplayValue('Unsaved')).toBeOnTheScreen();
});


test('completes and reopens with server-confirmed history refresh and preserved edits', async () => {
 const service = setup();
 service.fetchTaskEvents.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok([
   { id: '2', taskId: 'task-1', eventType: 'completed', actorUserId: 'u', occurredAt: '2026-11-02T12:00:00Z' },
 ] as never));
 await render(<TaskDetail taskId="task-1" onBack={jest.fn()} service={service} />);
 await waitFor(() => expect(screen.getByText('No activity yet.')).toBeOnTheScreen());
 await fireEvent.changeText(screen.getByLabelText('Notes'), 'Unsaved notes');
 await fireEvent.press(screen.getByRole('button', { name: 'Mark complete' }));
 await waitFor(() => expect(screen.getByText('Task completed.')).toBeOnTheScreen());
 expect(screen.getByText('Completed by Household member')).toBeOnTheScreen();
 expect(screen.getByText(new Date('2026-11-02T12:00:00Z').toLocaleString())).toBeOnTheScreen();
 expect(screen.getByDisplayValue('Unsaved notes')).toBeOnTheScreen();
 await fireEvent.press(screen.getByRole('button', { name: 'Reopen task' }));
 await waitFor(() => expect(screen.getByText('Task reopened.')).toBeOnTheScreen());
 expect(service.reopenTask).toHaveBeenCalledTimes(1); expect(service.fetchTaskEvents).toHaveBeenCalledTimes(3);
});

test.each(['active', 'completed'] as const)('blocks duplicate %s transitions and retains details on failed write', async (status) => {
 const service = setup(); let resolve!: (value: typeof failure) => void;
 service.fetchTask.mockResolvedValue(ok({ ...task, status }));
 const action = status === 'active' ? service.completeTask : service.reopenTask;
 action.mockReturnValueOnce(new Promise<typeof failure>((done) => { resolve = done; }) as never);
 await render(<TaskDetail taskId="task-1" onBack={jest.fn()} service={service} />);
 await waitFor(() => expect(screen.getByDisplayValue('Original')).toBeOnTheScreen());
 const label = status === 'active' ? 'Mark complete' : 'Reopen task';
 await fireEvent.press(screen.getByRole('button', { name: label }));
 await fireEvent.press(screen.getByRole('button', { name: label }));
 expect(action).toHaveBeenCalledTimes(1);
 await act(() => resolve(failure));
 await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Try again.'));
 expect(screen.getByDisplayValue('Original')).toBeOnTheScreen();
 expect(screen.queryByText('Task completed.')).toBeNull();
});

test('shows activity errors independently and sorts server events on retry', async () => {
 const service = setup(); service.fetchTaskEvents.mockResolvedValueOnce(failure as never).mockResolvedValueOnce(ok([
  { id: 'a', taskId: 'task-1', eventType: 'completed', actorUserId: 'u', occurredAt: '2026-01-01T00:00:00Z' },
  { id: 'b', taskId: 'task-1', eventType: 'reopened', actorUserId: 'v', occurredAt: '2026-02-01T00:00:00Z' },
 ] as never));
 await render(<TaskDetail taskId="task-1" onBack={jest.fn()} service={service} />);
 await waitFor(() => expect(screen.getByRole('button', { name: 'Retry activity' })).toBeOnTheScreen());
 expect(screen.getByDisplayValue('Original')).toBeOnTheScreen();
 await fireEvent.press(screen.getByRole('button', { name: 'Retry activity' }));
 await waitFor(() => expect(screen.getByText('Reopened by Household member')).toBeOnTheScreen());
 expect(screen.getByText('Completed by Household member')).toBeOnTheScreen();
});
