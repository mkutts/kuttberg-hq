import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../src/auth/AuthProvider';
import { TaskDetail } from '../../src/tasks/TaskDetail';

export default function TaskDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, session } = useAuth();
  const userId = status === 'signedIn' ? session?.user.id : undefined;
  return userId && typeof id === 'string' ? <TaskDetail key={`${userId}:${id}`} taskId={id} onBack={() => router.back()} /> : null;
}
