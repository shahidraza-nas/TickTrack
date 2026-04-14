import { useEffect, useMemo, useState } from 'react';
import Flatpickr from 'react-flatpickr';
import 'flatpickr/dist/flatpickr.min.css';
import { buildDefaultRange, formatDateLabel, formatDuration } from './lib/timer';
import { Calendar, ChevronDown, ChevronRight, Clock, Folder, ListTodo, Play, Plus, Square, Trash2 } from 'lucide-react';
import { SecondsProgressRing } from './components/SecondsProgressRing';

function rangeToDates(range) {
  return [new Date(range.startDate), new Date(range.endDate)];
}

function normalizeRange(dates) {
  if (!dates || dates.length === 0) {
    return buildDefaultRange();
  }

  const sorted = dates.slice().sort((a, b) => a.getTime() - b.getTime());
  const first = sorted[0];
  const second = sorted[1] || sorted[0];

  const startDate = first.toISOString().slice(0, 10);
  const endDate = second.toISOString().slice(0, 10);
  return { startDate, endDate };
}

function isLink(value) {
  return /^https?:\/\//i.test(value);
}

function renderName(name) {
  if (isLink(name)) {
    return (
      <a
        href={name}
        target="_blank"
        rel="noreferrer"
        className="block break-words text-sm font-medium text-white transition hover:text-slate-100"
      >
        {name}
      </a>
    );
  }

  return <p className="break-words text-sm font-medium text-white">{name}</p>;
}

function unwrap(result) {
  if (result && typeof result === 'object' && 'error' in result && result.error) {
    throw new Error(result.error);
  }
  return result;
}

function useTick(shouldTick) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!shouldTick) return;
    // Slightly smoother UI for progress indicators without being too chatty.
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [shouldTick]);
  return now;
}

function computeLiveDuration(node, nowMs) {
  const base = typeof node.baseDuration === 'number' ? node.baseDuration : 0;
  if (!node.isActive || !node.activeStartTime) return base;
  const started = new Date(node.activeStartTime).getTime();
  if (!Number.isFinite(started)) return base;
  return base + Math.max(0, (nowMs - started) / 1000);
}

function IconForType({ type }) {
  if (type === 'project') return <Folder className="h-4 w-4 text-slate-400" />;
  if (type === 'task') return <ListTodo className="h-4 w-4 text-slate-400" />;
  return <ListTodo className="h-4 w-4 text-slate-500" />;
}

function TimerPill({ node, nowMs }) {
  // const live = computeLiveDuration(node, nowMs);
  // const secondsInMinute = ((live % 60) + 60) % 60;
  // const minuteProgress = secondsInMinute / 60;
  // const showSecondsRing = Boolean(node?.isActive);

  // const label = (() => {
  //   const totalSeconds = Math.max(0, live);
  //   const hours = Math.floor(totalSeconds / 3600);
  //   const minutes = Math.floor((totalSeconds % 3600) / 60);
  //   // Keep label short because this is a 40px chip.
  //   if (hours > 0) return `${hours}h`;
  //   return `${minutes}m`;


  // Total elapsed seconds
  const live = computeLiveDuration(node, nowMs);

  // ===== Seconds progress inside current minute =====
  const secondsInMinute = ((live % 60) + 60) % 60;
  const secondsProgress = secondsInMinute / 60;

  // ===== Minutes progress inside current hour =====
  const minutesInHour = Math.floor((live % 3600) / 60);
  const minutesProgress = minutesInHour / 60;

  // Only animate rings when timer is active
  const showSecondsRing = Boolean(node?.isActive);

  // ===== Center label =====
  const label = (() => {
    const totalSeconds = Math.max(0, live);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    // Keep label short because pill is only 40px
    if (hours > 0) return `${hours}h:${minutes}m`;

    return `${minutes}m`;
  })();

  return (
    <div
      className="relative inline-flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-800 bg-slate-950/90 text-[11px] font-semibold leading-none text-slate-200"
      title={showSecondsRing ? 'Seconds progress' : undefined}
    >
      {/* {showSecondsRing ? (
        <span className="pointer-events-none absolute inset-0 rounded-full">
          <SecondsProgressRing
            progress={minuteProgress}
            size={40}
            variant="ring"
            strokeWidth={2.8}
            trackColor="rgba(148, 163, 184, 0.18)"
            progressColor="rgba(56, 189, 248, 0.95)"
            inset={2.2}
            showBackground={false}
            showGlow={false}
            className="absolute inset-0"
          />
        </span>
      ) : null} */}
      {showSecondsRing ? (
        <span className="pointer-events-none absolute inset-0 rounded-full">

          {/* ===== Outer ring = Minutes progress inside hour ===== */}
          <SecondsProgressRing
            progress={minutesProgress}
            size={46}
            variant="ring"
            strokeWidth={2.8}
            trackColor="rgba(148,163,184,0.12)"
            progressColor="rgba(34,197,94,0.9)"
            inset={0.8}
            showBackground={false}
            showGlow={false}
            className="absolute inset-0"
          />

          {/* ===== Inner ring = Seconds progress inside minute ===== */}
          <SecondsProgressRing
            progress={secondsProgress}
            size={40}
            variant="ring"
            strokeWidth={2.8}
            trackColor="rgba(148,163,184,0.18)"
            progressColor="rgba(56,189,248,0.95)"
            inset={2.8}
            showBackground={false}
            showGlow={false}
            className="absolute inset-0"
          />

        </span>
      ) : null}
      <span className="relative z-10 tabular-nums">{label}</span>
    </div>
  );
}

function RowActions({ node, nowMs, onToggleTimer, onDelete }) {
  return (
    <div className="flex items-center gap-2">
      <TimerPill node={node} nowMs={nowMs} />
      <button
        onClick={() => onToggleTimer(node.type, node.id)}
        className="rounded-full border border-slate-800 bg-slate-950/90 p-2 text-slate-300 transition hover:border-slate-600 hover:bg-slate-900 hover:text-white"
        title={node.isActive ? 'Stop timer' : 'Start timer'}
      >
        {node.isActive ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
      <button
        onClick={() => onDelete(node.type, node.id)}
        className="rounded-full border border-slate-800 bg-slate-950/90 p-2 text-slate-300 transition hover:border-red-500 hover:bg-red-600 hover:text-white"
        title={`Delete ${node.type}`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

function NodeHeader({ node, right }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <IconForType type={node.type} />
        <div className="min-w-0">
          {renderName(node.name)}
          <p className="text-xs text-slate-500">{formatDateLabel(node.createdAt)}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">{right}</div>
    </div>
  );
}

function TaskCard({
  task,
  expanded,
  onToggleExpanded,
  subtaskDraft,
  onSubtaskDraftChange,
  onAddSubtask,
  nowMs,
  onToggleTimer,
  onDelete,
}) {
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  return (
    <div className="rounded-3xl border border-slate-700 bg-slate-900/70 p-4">
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          onClick={onToggleExpanded}
          className="mt-1 inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-800 bg-slate-950/70 text-slate-300 transition hover:bg-slate-900"
          title={expanded ? 'Collapse' : 'Expand'}
        >
          {expanded ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        <div className="min-w-0 flex-1">
          <NodeHeader
            node={task}
            right={<RowActions node={task} nowMs={nowMs} onToggleTimer={onToggleTimer} onDelete={onDelete} />}
          />
        </div>
      </div>

      {expanded ? (
        <div className="mt-4 space-y-3">
          <div className="flex gap-2">
            <input
              value={subtaskDraft}
              onChange={(e) => onSubtaskDraftChange(e.target.value)}
              placeholder="Add a subtask…"
              className="flex-1 rounded-2xl border border-slate-800 bg-slate-950/90 px-4 py-2.5 text-sm text-slate-50 outline-none transition focus:border-slate-600 focus:ring-2 focus:ring-slate-600"
            />
            <button
              type="button"
              onClick={onAddSubtask}
              className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>

          {subtasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 px-4 py-6 text-center text-sm text-slate-500">
              No subtasks yet.
            </div>
          ) : (
            <div className="space-y-2">
              {subtasks.map((st) => (
                <div key={st.id} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
                  <NodeHeader
                    node={st}
                    right={<RowActions node={st} nowMs={nowMs} onToggleTimer={onToggleTimer} onDelete={onDelete} />}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ProjectCard({
  project,
  expanded,
  onToggleExpanded,
  taskDraft,
  onTaskDraftChange,
  onAddTask,
  expandedTasks,
  onToggleTaskExpanded,
  subtaskDraftByTaskId,
  onSubtaskDraftChange,
  onAddSubtask,
  nowMs,
  onToggleTimer,
  onDelete,
}) {
  const tasks = Array.isArray(project.tasks) ? project.tasks : [];
  return (
    <div className="rounded-[28px] border border-slate-800 bg-slate-900/80 p-5 shadow-soft">
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          onClick={onToggleExpanded}
          className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-800 bg-slate-950/70 text-slate-300 transition hover:bg-slate-900"
          title={expanded ? 'Collapse' : 'Expand'}
        >
          {expanded ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>
        <div className="min-w-0 flex-1">
          <NodeHeader
            node={project}
            right={<RowActions node={project} nowMs={nowMs} onToggleTimer={onToggleTimer} onDelete={onDelete} />}
          />
        </div>
      </div>

      {expanded ? (
        <div className="mt-5 space-y-4">
          <div className="flex gap-2">
            <input
              value={taskDraft}
              onChange={(e) => onTaskDraftChange(e.target.value)}
              placeholder="New task for this project…"
              className="flex-1 rounded-2xl border border-slate-700 bg-slate-950/90 px-4 py-2.5 text-sm text-slate-50 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-600/40"
            />
            <button
              type="button"
              onClick={onAddTask}
              className="inline-flex items-center gap-2 rounded-2xl bg-sky-500/20 px-4 py-2.5 text-sm font-semibold text-sky-100 transition hover:bg-sky-500/30"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>

          {tasks.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-950/60 px-4 py-8 text-center text-sm text-slate-500">
              No tasks yet.
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((t) => (
                <TaskCard
                  key={t.id}
                  task={t}
                  expanded={expandedTasks.has(t.id)}
                  onToggleExpanded={() => onToggleTaskExpanded(t.id)}
                  subtaskDraft={subtaskDraftByTaskId[String(t.id)] || ''}
                  onSubtaskDraftChange={(value) => onSubtaskDraftChange(t.id, value)}
                  onAddSubtask={() => onAddSubtask(t.id)}
                  nowMs={nowMs}
                  onToggleTimer={onToggleTimer}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function App() {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDates, setSelectedDates] = useState([new Date(todayIso), new Date(todayIso)]);
  const [data, setData] = useState({ projects: [], orphanTasks: [] });
  const [summary, setSummary] = useState({ total: 0, active: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [activeDatePreset, setActiveDatePreset] = useState('today');

  const [projectInput, setProjectInput] = useState('');
  const [taskDraftByProjectId, setTaskDraftByProjectId] = useState({});
  const [subtaskDraftByTaskId, setSubtaskDraftByTaskId] = useState({});
  const [orphanTaskInput, setOrphanTaskInput] = useState('');
  const [quickAddMode, setQuickAddMode] = useState('task');
  const [quickAddValue, setQuickAddValue] = useState('');

  const [expandedProjects, setExpandedProjects] = useState(() => new Set());
  const [expandedTasks, setExpandedTasks] = useState(() => new Set());

  const currentRange = useMemo(() => normalizeRange(selectedDates), [selectedDates]);
  const hasAnyActive = useMemo(() => {
    const isActive = (n) => Boolean(n?.isActive);
    const anySubtaskActive = (t) => Array.isArray(t.subtasks) && t.subtasks.some(isActive);
    const anyTaskActive = (p) => Array.isArray(p.tasks) && p.tasks.some((t) => isActive(t) || anySubtaskActive(t));
    return (
      (Array.isArray(data.projects) && data.projects.some((p) => isActive(p) || anyTaskActive(p))) ||
      (Array.isArray(data.orphanTasks) && data.orphanTasks.some((t) => isActive(t) || anySubtaskActive(t)))
    );
  }, [data]);
  const nowMs = useTick(hasAnyActive && !isDatePickerOpen);

  const loadAll = async () => {
    setIsLoading(true);
    setError('');
    try {
      const loaded = unwrap(await window.tickTrack.loadTargets(currentRange));
      setData(loaded);
      const summaryLoaded = unwrap(await window.tickTrack.loadSummary(currentRange));
      setSummary(summaryLoaded);
    } catch (e) {
      setError(String(e?.message || e));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRange]);

  const setRange = (range) => setSelectedDates(rangeToDates(range));

  const handleToday = () => {
    const today = new Date().toISOString().slice(0, 10);
    setActiveDatePreset('today');
    setRange({ startDate: today, endDate: today });
  };

  const handleYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.toISOString().slice(0, 10);
    setActiveDatePreset('yesterday');
    setRange({ startDate: y, endDate: y });
  };

  const handleLast7 = () => {
    setActiveDatePreset('last7');
    setRange(buildDefaultRange());
  };

  const handleThisMonth = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
    setActiveDatePreset('month');
    setRange({ startDate: start, endDate: end });
  };

  const rangeLabel = useMemo(() => {
    const fmt = (iso) =>
      new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(`${iso}T00:00:00`));
    const { startDate, endDate } = currentRange;
    if (startDate === endDate) return fmt(startDate);
    return `${fmt(startDate)} – ${fmt(endDate)}`;
  }, [currentRange]);

  const shiftSeconds = 8 * 60 * 60;
  const trackedSeconds = typeof summary.total === 'number' ? summary.total : 0;
  const shiftProgress = Math.max(0, Math.min(1, trackedSeconds / shiftSeconds));

  const toggleExpandedProject = (projectId) => {
    setExpandedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const toggleExpandedTask = (taskId) => {
    setExpandedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const handleToggleTimer = async (targetType, targetId) => {
    try {
      unwrap(await window.tickTrack.toggleTimer({ targetType, targetId }));
      await loadAll();
    } catch (e) {
      setError(String(e?.message || e));
    }
  };

  const handleDeleteTarget = async (targetType, targetId) => {
    try {
      unwrap(await window.tickTrack.deleteTarget({ targetType, targetId }));
      await loadAll();
    } catch (e) {
      setError(String(e?.message || e));
    }
  };

  const handleAddProject = async (nameOverride) => {
    const name = String(nameOverride ?? projectInput).trim();
    if (!name) return;
    try {
      unwrap(await window.tickTrack.addProject(name));
      setProjectInput('');
      await loadAll();
    } catch (e) {
      setError(String(e?.message || e));
    }
  };

  const handleAddTask = async (projectId, nameOverride) => {
    const name = String(
      nameOverride ??
      (projectId == null ? orphanTaskInput : taskDraftByProjectId[String(projectId)] || '')
    ).trim();
    if (!name) return;
    try {
      unwrap(await window.tickTrack.addTask({ name, projectId: projectId ?? null }));
      if (projectId == null) {
        setOrphanTaskInput('');
      } else {
        setTaskDraftByProjectId((prev) => ({ ...prev, [String(projectId)]: '' }));
        setExpandedProjects((prev) => new Set(prev).add(projectId));
      }
      await loadAll();
    } catch (e) {
      setError(String(e?.message || e));
    }
  };

  const handleAddSubtask = async (taskId) => {
    const name = (subtaskDraftByTaskId[String(taskId)] || '').trim();
    if (!name) return;
    try {
      unwrap(await window.tickTrack.addSubtask({ name, taskId }));
      setSubtaskDraftByTaskId((prev) => ({ ...prev, [String(taskId)]: '' }));
      setExpandedTasks((prev) => new Set(prev).add(taskId));
      await loadAll();
    } catch (e) {
      setError(String(e?.message || e));
    }
  };

  const handleQuickAdd = async () => {
    const value = quickAddValue.trim();
    if (!value) return;
    if (quickAddMode === 'project') {
      setQuickAddValue('');
      await handleAddProject(value);
    } else {
      setQuickAddValue('');
      await handleAddTask(null, value);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <div className="mx-auto max-w-3xl px-5 pb-10">
        <header className="sticky top-0 z-20 -mx-5 border-b border-slate-900/80 bg-slate-950/85 px-5 py-4 backdrop-blur">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.35em] text-slate-500">BumbleBee</p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight text-white">Projects</h1>
              <p className="mt-1 text-xs text-slate-400">Filter: {rangeLabel}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <div className="rounded-full border border-slate-800 bg-slate-950/90 px-3 py-1 text-xs font-semibold text-slate-200">
                  {summary.active} active
                </div>
                <div className="rounded-full border border-slate-800 bg-slate-950/90 px-3 py-1 text-xs font-semibold text-slate-200">
                  {formatDuration(summary.total)}
                </div>
              </div>
              <p className="text-[11px] text-slate-500">{isLoading ? 'Syncing…' : ''}</p>
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-950/60 px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-slate-500">Shift</p>
              <p className="text-[11px] font-semibold text-slate-300">{formatDuration(trackedSeconds)} / 8h</p>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-slate-900">
              <div
                className="h-2 rounded-full bg-emerald-500/80 transition-[width]"
                style={{ width: `${Math.round(shiftProgress * 100)}%` }}
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleYesterday}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${activeDatePreset === 'yesterday'
                ? 'border-sky-400/60 bg-slate-950 text-slate-50 ring-2 ring-sky-500/25'
                : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:bg-slate-900'
                }`}
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={handleToday}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${activeDatePreset === 'today'
                ? 'border-sky-400/60 bg-slate-950 text-slate-50 ring-2 ring-sky-500/25'
                : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:bg-slate-900'
                }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleLast7}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${activeDatePreset === 'last7'
                ? 'border-sky-400/60 bg-slate-950 text-slate-50 ring-2 ring-sky-500/25'
                : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:bg-slate-900'
                }`}
            >
              Last 7
            </button>
            <button
              type="button"
              onClick={handleThisMonth}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${activeDatePreset === 'month'
                ? 'border-sky-400/60 bg-slate-950 text-slate-50 ring-2 ring-sky-500/25'
                : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:bg-slate-900'
                }`}
            >
              This month
            </button>

            <div className="relative">
              <Flatpickr
                value={selectedDates}
                options={{
                  mode: 'range',
                  dateFormat: 'Y-m-d',
                  altInput: true,
                  altFormat: 'M j, Y',
                  altInputClass:
                    'w-[220px] rounded-full border border-slate-800 bg-slate-950/70 py-1.5 pl-9 pr-3 text-xs font-semibold text-slate-200 outline-none transition focus:border-slate-600 focus:ring-2 focus:ring-slate-700',
                  disableMobile: true,
                  allowInput: false,
                  closeOnSelect: true,
                  clickOpens: true,
                  showMonths: 1,
                  static: true,
                }}
                onChange={(dates) => {
                  if (dates && dates.length === 2) {
                    setActiveDatePreset('custom');
                    setSelectedDates(dates);
                  }
                }}
                onOpen={() => setIsDatePickerOpen(true)}
                onClose={() => setIsDatePickerOpen(false)}
                className="hidden"
              />
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
            <button
              type="button"
              onClick={handleLast7}
              className="rounded-full border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-900"
              title="Reset filter"
            >
              Clear
            </button>
          </div>

          {error ? (
            <div className="mt-3 rounded-2xl border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          ) : null}
        </header>

        <section className="mt-5 rounded-[28px] border border-slate-800 bg-slate-900/60 p-4 shadow-soft">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.35em] text-slate-500">Quick Add</p>
              {/* <p className="mt-1 text-sm text-slate-300">Add a Project or Task.</p> */}
            </div>

            <div className="relative w-full rounded-full border border-slate-800 bg-slate-950/70 p-1">
              <div
                className={`absolute inset-y-1 rounded-full bg-slate-900/70 ring-1 ring-white/10 transition-all ${quickAddMode === 'task' ? 'left-1 right-1/2 mr-1' : 'right-1 left-1/2 ml-1'
                  }`}
              />
              <button
                type="button"
                onClick={() => setQuickAddMode('task')}
                className={`relative z-10 w-1/2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${quickAddMode === 'task'
                  ? 'text-slate-50 ring-2 ring-sky-500/35'
                  : 'text-slate-300 hover:text-slate-100'
                  }`}
              >
                Task
              </button>
              <button
                type="button"
                onClick={() => setQuickAddMode('project')}
                className={`relative z-10 w-1/2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${quickAddMode === 'project'
                  ? 'text-slate-50 ring-2 ring-emerald-500/30'
                  : 'text-slate-300 hover:text-slate-100'
                  }`}
              >
                Project
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <input
                value={quickAddValue}
                onChange={(e) => setQuickAddValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleQuickAdd();
                }}
                placeholder={quickAddMode === 'project' ? 'Project Name (e.g. ABC)…' : 'Task Name or Link…'}
                className={`w-full rounded-2xl border bg-slate-950/80 px-4 py-3 text-sm text-slate-50 outline-none transition ${quickAddMode === 'project'
                  ? 'border-slate-700 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-600/40'
                  : 'border-slate-700 focus:border-sky-500 focus:ring-2 focus:ring-sky-600/40'
                  }`}
              />
            </div>

            <button
              type="button"
              onClick={handleQuickAdd}
              className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition sm:min-w-[140px] ${quickAddMode === 'project'
                ? 'bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                : 'bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                }`}
            >
              Create
            </button>
          </div>

          <div className="mt-2" />
        </section>

        <section className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Folder className="h-4 w-4 text-slate-400" />
              Projects
            </p>
            <p className="text-xs text-slate-500">{isLoading ? 'Loading…' : ''}</p>
          </div>

          {Array.isArray(data.projects) && data.projects.length > 0 ? (
            data.projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                expanded={expandedProjects.has(p.id)}
                onToggleExpanded={() => toggleExpandedProject(p.id)}
                taskDraft={taskDraftByProjectId[String(p.id)] || ''}
                onTaskDraftChange={(value) => setTaskDraftByProjectId((prev) => ({ ...prev, [String(p.id)]: value }))}
                onAddTask={() => handleAddTask(p.id)}
                expandedTasks={expandedTasks}
                onToggleTaskExpanded={toggleExpandedTask}
                subtaskDraftByTaskId={subtaskDraftByTaskId}
                onSubtaskDraftChange={(taskId, value) =>
                  setSubtaskDraftByTaskId((prev) => ({ ...prev, [String(taskId)]: value }))
                }
                onAddSubtask={handleAddSubtask}
                nowMs={nowMs}
                onToggleTimer={handleToggleTimer}
                onDelete={handleDeleteTarget}
              />
            ))
          ) : (
            <div className="rounded-[28px] border border-dashed border-slate-800 bg-slate-950/60 px-5 py-10 text-center text-slate-500">
              No projects yet. Add one above.
            </div>
          )}

          {Array.isArray(data.orphanTasks) && data.orphanTasks.length > 0 ? (
            <div className="rounded-[28px] border border-slate-800 bg-slate-900/60 p-5">
              <div className="mb-4 flex items-center justify-between">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <ListTodo className="h-4 w-4 text-slate-400" />
                  Tasks
                </p>
              </div>
              <div className="space-y-3">
                {data.orphanTasks.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    expanded={expandedTasks.has(t.id)}
                    onToggleExpanded={() => toggleExpandedTask(t.id)}
                    subtaskDraft={subtaskDraftByTaskId[String(t.id)] || ''}
                    onSubtaskDraftChange={(value) =>
                      setSubtaskDraftByTaskId((prev) => ({ ...prev, [String(t.id)]: value }))
                    }
                    onAddSubtask={() => handleAddSubtask(t.id)}
                    nowMs={nowMs}
                    onToggleTimer={handleToggleTimer}
                    onDelete={handleDeleteTarget}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default App;
