import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { AppButton } from '../components/ui/AppButton';
import { AppCard } from '../components/ui/AppCard';
import { AppScreen } from '../components/ui/AppScreen';
import { AppText } from '../components/ui/AppText';
import { colors, radii, spacing } from '../theme';
import { taskPriorities, taskService, type Task, type TaskEvent, type TaskPriority, type WorkspaceOption } from './taskService';

type Service = Pick<typeof taskService, 'fetchTask' | 'fetchWorkspaceOptions' | 'updateTask' | 'completeTask' | 'reopenTask' | 'fetchTaskEvents'>;
type Props = { taskId: string; onBack: () => void; service?: Service };

export function TaskDetail(props: Props) {
  return <TaskDetailContent key={props.taskId} {...props} />;
}

function TaskDetailContent({ taskId, onBack, service = taskService }: Props) {
  const [task, setTask] = useState<Task | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [dueDate, setDueDate] = useState('');
  const [workspaceId, setWorkspaceId] = useState('');
  const [inbox, setInbox] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const generation = useRef(0);
  const historyGeneration = useRef(0);
  const [calendar, setCalendar] = useState(false);
  const [month, setMonth] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() }; });
  const active = useRef(false);
  const busy = useRef(false);

  const loadHistory = useCallback(async (request: number) => {
    const historyRequest = ++historyGeneration.current;
    setHistoryLoading(true); setHistoryError(null);
    try {
      const result = await service.fetchTaskEvents(taskId);
      if (!active.current || generation.current !== request || historyGeneration.current !== historyRequest) return;
      if (!result.ok) { setEvents([]); setHistoryError(result.error.message); }
      else setEvents([...result.data].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id)));
    } catch { if (active.current && generation.current === request && historyGeneration.current === historyRequest) { setEvents([]); setHistoryError('Unable to load activity. Please try again.'); } }
    finally { if (active.current && generation.current === request && historyGeneration.current === historyRequest) setHistoryLoading(false); }
  }, [service, taskId]);

  useEffect(() => {
    active.current = true;
    const request = ++generation.current;
    void loadHistory(request);
    void (async () => {
      try {
        const [t, w] = await Promise.all([service.fetchTask(taskId), service.fetchWorkspaceOptions()]);
        if (!active.current || generation.current !== request) return;
        if (!t.ok || !w.ok) { setError(!t.ok ? t.error.message : !w.ok ? w.error.message : 'Unable to load task.'); setLoading(false); return; }
        setTask(t.data); setTitle(t.data.title); setNotes(t.data.description ?? ''); setPriority(t.data.priority);
        setDueDate(t.data.dueDate ?? ''); setWorkspaceId(t.data.workspaceId); setInbox(t.data.isInbox); setWorkspaces(w.data);
        if (t.data.dueDate) { const [year, m] = t.data.dueDate.split('-').map(Number); setMonth({ year, month: m - 1 }); }
        setLoading(false);
      } catch { if (active.current && generation.current === request) { setError('Unable to load task. Please try again.'); setLoading(false); } }
    })();
    return () => { active.current = false; generation.current += 1; };
  }, [service, taskId, loadHistory]);


  const transition = async () => {
    if (busy.current || !task || task.archivedAt) return;
    const request = generation.current;
    busy.current = true; setSaving(true); setError(null); setNotice(null);
    try {
      const result = await (task.status === 'active' ? service.completeTask(taskId) : service.reopenTask(taskId));
      if (!active.current || generation.current !== request) return;
      if (!result.ok) { setError(result.error.message); return; }
      setTask(result.data); setNotice(result.data.status === 'completed' ? 'Task completed.' : 'Task reopened.');
      await loadHistory(request);
    } catch { if (active.current && generation.current === request) setError('Unable to update task. Please try again.'); }
    finally { if (generation.current === request) { busy.current = false; if (active.current) setSaving(false); } }
  };

  const save = async () => {
    if (busy.current) return;
    if (!title.trim()) { setError('Task title is required.'); return; }
    if (title.length > 255) { setError('Task title must be 255 characters or fewer.'); return; }
    if (!workspaces.some((w) => w.id === workspaceId)) { setError('Choose an available workspace before saving.'); return; }
    const request = generation.current;
    busy.current = true; setSaving(true); setError(null);
    try {
      const options = await service.fetchWorkspaceOptions();
      if (!active.current || generation.current !== request) return;
      if (!options.ok) { setError(options.error.message); return; }
      setWorkspaces(options.data);
      if (!options.data.some((w) => w.id === workspaceId)) { setError('The selected workspace is no longer available. Choose another workspace.'); return; }
      const result = await service.updateTask(taskId, { title, description: notes === '' ? null : notes, priority, dueDate: dueDate || null, workspaceId, isInbox: inbox });
      if (!active.current || generation.current !== request) return;
      if (!result.ok) { setError(result.error.message); return; }
      onBack();
    } catch { if (active.current && generation.current === request) setError('Unable to save task. Please try again.'); }
    finally { if (generation.current === request) { busy.current = false; if (active.current) setSaving(false); } }
  };

  const shiftMonth = (delta: number) => setMonth((current) => { const d = new Date(current.year, current.month + delta, 1); return { year: d.getFullYear(), month: d.getMonth() }; });
  const days = new Date(month.year, month.month + 1, 0).getDate();
  const offset = new Date(month.year, month.month, 1).getDay();
  return <AppScreen scroll edges={['top', 'bottom', 'left', 'right']} contentStyle={styles.content}>
    <AppText variant="screenTitle" accessibilityRole="header">Task details</AppText>
    {loading ? <AppText>Loading task.</AppText> : task ? <>
      <AppCard style={styles.form}>
        <AppText variant="buttonLabel">Title</AppText>
        <TextInput accessibilityLabel="Task title" value={title} onChangeText={setTitle} maxLength={255} editable={!saving} style={styles.input} />
        <AppText variant="buttonLabel">Notes</AppText>
        <TextInput accessibilityLabel="Notes" value={notes} onChangeText={setNotes} multiline editable={!saving} style={[styles.input, styles.notes]} />
        <AppText variant="buttonLabel">Priority</AppText>
        <View style={styles.row}>{taskPriorities.map((p) => <Pressable key={p} accessibilityRole="radio" accessibilityLabel={`${p} priority`} accessibilityState={{ checked: priority === p }} disabled={saving} onPress={() => setPriority(p)} style={[styles.choice, priority === p && styles.selected]}><AppText>{p[0].toUpperCase() + p.slice(1)}</AppText></Pressable>)}</View>
        <AppText variant="buttonLabel">Due date</AppText>
        <TextInput accessibilityLabel="Due date, YYYY-MM-DD" value={dueDate} onChangeText={setDueDate} editable={!saving} placeholder="YYYY-MM-DD" placeholderTextColor={colors.secondaryText} style={styles.input} />
        <View style={styles.row}><AppButton label={calendar ? 'Hide calendar' : 'Choose date'} variant="secondary" disabled={saving} onPress={() => setCalendar(!calendar)} /><AppButton label="Clear date" variant="secondary" disabled={saving} onPress={() => setDueDate('')} /></View>
        {calendar && <View style={styles.form}>
          <View style={styles.row}><AppButton label="Previous month" variant="secondary" onPress={() => shiftMonth(-1)} /><AppText>{month.year}-{String(month.month + 1).padStart(2, '0')}</AppText><AppButton label="Next month" variant="secondary" onPress={() => shiftMonth(1)} /></View>
          <AppText>Sun   Mon   Tue   Wed   Thu   Fri   Sat</AppText>
          <View style={styles.grid}>{Array.from({ length: offset }, (_, i) => <View key={`blank${i}`} style={styles.day} />)}{Array.from({ length: days }, (_, i) => { const date = `${month.year}-${String(month.month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`; return <Pressable key={date} accessibilityRole="button" accessibilityLabel={`Select ${date}`} onPress={() => { setDueDate(date); setCalendar(false); }} style={[styles.day, dueDate === date && styles.selected]}><AppText>{i + 1}</AppText></Pressable>; })}</View>
        </View>}
        <AppText variant="buttonLabel">Workspace</AppText>
        {workspaces.map((w) => <Pressable key={w.id} accessibilityRole="radio" accessibilityState={{ checked: workspaceId === w.id }} accessibilityLabel={`${w.name}, ${w.privacy}`} disabled={saving} onPress={() => setWorkspaceId(w.id)} style={[styles.choice, workspaceId === w.id && styles.selected]}><AppText>{w.name} / {w.privacy === 'private' ? 'Private' : 'Shared'}</AppText></Pressable>)}
        {!workspaces.some((w) => w.id === workspaceId) && <AppText>Current workspace is unavailable. Choose an available workspace.</AppText>}
        <View style={styles.row}><AppText>Show in Inbox</AppText><Switch accessibilityLabel="Show in Inbox" value={inbox} onValueChange={setInbox} disabled={saving} /></View>
        <AppText>Status: {task.status === 'active' ? 'Active' : 'Completed'}</AppText>
        <AppText variant="caption">Created: {new Date(task.createdAt).toLocaleDateString()}</AppText>
        {error && <AppText accessibilityRole="alert" style={styles.error}>{error}</AppText>}
      </AppCard>
      {notice && <AppText accessibilityLiveRegion="polite">{notice}</AppText>}
      {!task.archivedAt && <AppButton label={task.status === 'active' ? 'Mark complete' : 'Reopen task'} loading={saving} disabled={saving} onPress={() => void transition()} />}
      <AppCard style={styles.form}>
        <AppText variant="cardTitle" accessibilityRole="header">Activity</AppText>
        {historyLoading ? <AppText>Loading activity.</AppText> : historyError ? <><AppText accessibilityRole="alert">{historyError}</AppText><AppButton label="Retry activity" variant="secondary" onPress={() => void loadHistory(generation.current)} /></> : events.length === 0 ? <AppText>No activity yet.</AppText> : events.map((event) => <View key={event.id}><AppText>{event.eventType === 'completed' ? 'Completed' : 'Reopened'} by Household member</AppText><AppText variant="caption">{new Date(event.occurredAt).toLocaleString()}</AppText></View>)}
      </AppCard>
      <AppButton label="Save changes" loading={saving} onPress={() => void save()} />
      <AppButton label="Cancel" variant="secondary" disabled={saving} onPress={onBack} />
    </> : <><AppText accessibilityRole="alert">{error ?? 'Task is unavailable.'}</AppText><AppButton label="Back" variant="secondary" onPress={onBack} /></>}
  </AppScreen>;
}
const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: spacing.xl },
  form: { gap: spacing.md }, row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: radii.input, backgroundColor: colors.elevated, color: colors.text, fontSize: 17, padding: spacing.md },
  notes: { minHeight: 100, textAlignVertical: 'top' }, choice: { minHeight: 48, justifyContent: 'center', padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radii.input }, selected: { backgroundColor: colors.secondaryPressed, borderColor: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap' }, day: { width: '14.28%', minHeight: 44, alignItems: 'center', justifyContent: 'center' }, error: { color: colors.error },
});
