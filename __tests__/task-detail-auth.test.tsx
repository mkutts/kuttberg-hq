import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import TaskDetailRoute from '../app/task/[id]';
import { taskService } from '../src/tasks/taskService';

let mockUser: string | null = 'a';
jest.mock('../src/auth/AuthProvider', () => ({ useAuth: () => ({ status: mockUser ? 'signedIn' : 'signedOut', session: mockUser ? { user: { id: mockUser } } : null }) }));
jest.mock('expo-router', () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => ({ id: 'task' }) }));
jest.mock('../src/tasks/taskService', () => ({ taskPriorities: ['low', 'normal', 'high'], taskService: { fetchTask: jest.fn(), fetchWorkspaceOptions: jest.fn(), updateTask: jest.fn(), completeTask: jest.fn(), reopenTask: jest.fn(), fetchTaskEvents: jest.fn() } }));
const ok = <T,>(data: T) => ({ ok: true as const, data });
const task = { id: 'task', workspaceId: 'w', createdBy: 'a', title: 'Private A', description: null, priority: 'normal' as const, status: 'active' as const, dueDate: null, isInbox: true, archivedAt: null, createdAt: '2026-01-01T12:00:00Z', updatedAt: '2026-01-01T12:00:00Z' };
const workspace = { id: 'w', name: 'Personal', slug: 'p', workspaceType: 'personal' as const, privacy: 'private' as const };
beforeEach(() => { mockUser = 'a'; jest.resetAllMocks(); jest.mocked(taskService.fetchTaskEvents).mockResolvedValue(ok([])); jest.mocked(taskService.fetchWorkspaceOptions).mockResolvedValue(ok([workspace])); });

test('account switch clears unsaved edits and discards a pending save', async () => {
 let resolve!: (value: ReturnType<typeof ok<typeof task>>) => void;
 jest.mocked(taskService.fetchTask).mockResolvedValueOnce(ok(task)).mockResolvedValueOnce(ok({ ...task, title: 'Private B' }));
 jest.mocked(taskService.updateTask).mockReturnValueOnce(new Promise((done) => { resolve = done; }));
 const view = await render(<TaskDetailRoute />);
 await waitFor(() => expect(screen.getByDisplayValue('Private A')).toBeOnTheScreen());
 await fireEvent.changeText(screen.getByLabelText('Task title'), 'Unsaved A');
 await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
 await waitFor(() => expect(taskService.updateTask).toHaveBeenCalled());
 mockUser = 'b'; await view.rerender(<TaskDetailRoute />);
 expect(screen.queryByDisplayValue('Unsaved A')).toBeNull();
 await waitFor(() => expect(screen.getByDisplayValue('Private B')).toBeOnTheScreen());
 await act(() => resolve(ok(task)));
 expect(screen.queryByDisplayValue('Unsaved A')).toBeNull();
 expect(require('expo-router').router.back).not.toHaveBeenCalled();
 mockUser = null; await view.rerender(<TaskDetailRoute />);
 expect(screen.queryByDisplayValue('Private B')).toBeNull();
});

test('account switch discards a pending previous-account load', async () => {
 let resolve!: (value: ReturnType<typeof ok<typeof task>>) => void;
 jest.mocked(taskService.fetchTask).mockReturnValueOnce(new Promise((done) => { resolve = done; })).mockResolvedValueOnce(ok({ ...task, title: 'Private B' }));
 const view = await render(<TaskDetailRoute />);
 mockUser = 'b'; await view.rerender(<TaskDetailRoute />);
 await waitFor(() => expect(screen.getByDisplayValue('Private B')).toBeOnTheScreen());
 await act(() => resolve(ok(task)));
 expect(screen.queryByDisplayValue('Private A')).toBeNull();
});


test('account switch discards pending transition and activity results', async () => {
 let resolveTransition!: (value: ReturnType<typeof ok<typeof task>>) => void;
 let resolveHistory!: (value: ReturnType<typeof ok<never[]>>) => void;
 jest.mocked(taskService.fetchTask).mockResolvedValueOnce(ok(task)).mockResolvedValueOnce(ok({ ...task, title: 'Private B' }));
 jest.mocked(taskService.fetchTaskEvents).mockReturnValueOnce(new Promise((done) => { resolveHistory = done as typeof resolveHistory; })).mockResolvedValueOnce(ok([]));
 jest.mocked(taskService.completeTask).mockReturnValueOnce(new Promise((done) => { resolveTransition = done; }));
 const view = await render(<TaskDetailRoute />); await waitFor(() => expect(screen.getByDisplayValue('Private A')).toBeOnTheScreen());
 await fireEvent.press(screen.getByRole('button', { name: 'Mark complete' }));
 mockUser = 'b'; await view.rerender(<TaskDetailRoute />); await waitFor(() => expect(screen.getByDisplayValue('Private B')).toBeOnTheScreen());
 await act(() => { resolveTransition(ok(task)); resolveHistory(ok([])); });
 expect(screen.queryByText('Task completed.')).toBeNull(); expect(screen.getByDisplayValue('Private B')).toBeOnTheScreen();
 mockUser = null; await view.rerender(<TaskDetailRoute />); expect(screen.queryByDisplayValue('Private B')).toBeNull();
});
