import { CheckSquare, HardDrive, Plus, Square, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';

type Priority = 'low' | 'medium' | 'high';

interface TaskItem {
  id: string;
  text: string;
  completed: boolean;
  priority: Priority;
  createdAt: number;
}

const STORAGE_KEY = 'deskkit-local-tasks';
const MAX_TASK_TEXT = 280;

function loadTasks(): TaskItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (t): t is TaskItem =>
          Boolean(t && typeof t.id === 'string' && typeof t.text === 'string')
      );
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function sortTasks(list: TaskItem[]): TaskItem[] {
  const prioWeight: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  return [...list].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (prioWeight[a.priority] !== prioWeight[b.priority]) {
      return prioWeight[a.priority] - prioWeight[b.priority];
    }
    return b.createdAt - a.createdAt;
  });
}

export function CloudTasksTool() {
  const [tasks, setTasks] = useState<TaskItem[]>(() => sortTasks(loadTasks()));
  const [newText, setNewText] = useState('');
  const [newPriority, setNewPriority] = useState<Priority>('medium');
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore quota errors
    }
  }, [tasks]);

  const handleAddTask = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newText.trim().slice(0, MAX_TASK_TEXT);
    if (!trimmed) return;
    const item: TaskItem = {
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: trimmed,
      completed: false,
      priority: newPriority,
      createdAt: Date.now(),
    };
    setTasks((prev) => sortTasks([item, ...prev]));
    setNewText('');
  };

  const toggleTask = (id: string) => {
    setTasks((prev) =>
      sortTasks(prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)))
    );
  };

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const clearCompleted = () => {
    setTasks((prev) => prev.filter((t) => !t.completed));
  };

  const filteredTasks = useMemo(() => {
    if (filter === 'active') return tasks.filter((t) => !t.completed);
    if (filter === 'completed') return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, filter]);

  const activeCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);
  const completedCount = tasks.length - activeCount;

  const priorityLabel = (p: Priority) => {
    if (p === 'high') return { text: 'High priority', cls: 'text-rose-600 dark:text-rose-400' };
    if (p === 'low') return { text: 'Low priority', cls: 'text-slate-500 dark:text-slate-400' };
    return { text: 'Normal', cls: 'text-amber-600 dark:text-amber-400' };
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
        <HardDrive className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
        <span>Saved locally in your browser &mdash; works completely offline.</span>
      </div>

      {/* Add Task Form */}
      <form
        onSubmit={handleAddTask}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          maxLength={MAX_TASK_TEXT}
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          placeholder="Add a task..."
          aria-label="New task description"
          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <select
            aria-label="Task priority"
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as Priority)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200"
          >
            <option value="low">Low</option>
            <option value="medium">Normal</option>
            <option value="high">High</option>
          </select>
          <button
            type="submit"
            disabled={!newText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Task</span>
          </button>
        </div>
      </form>

      {/* Task List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(
              [
                { id: 'all', label: `All (${tasks.length})` },
                { id: 'active', label: `Active (${activeCount})` },
                { id: 'completed', label: `Done (${completedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={clearCompleted}
              className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
            >
              Clear Completed
            </button>
          )}
        </div>

        {filteredTasks.length === 0 ? (
          <div className="py-12 text-center border-t border-slate-100 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {tasks.length === 0 ? 'No tasks yet' : 'No tasks in this view'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add a task above to save it to your local checklist.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {filteredTasks.map((task) => {
              const pMeta = priorityLabel(task.priority);
              return (
                <li key={task.id} className="py-3 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-4 h-4 mt-0.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 mt-0.5 text-slate-400 group-hover:text-indigo-500 shrink-0" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div
                        className={`text-sm break-words ${
                          task.completed
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.text}
                      </div>
                      <div className={`text-[11px] font-medium ${pMeta.cls}`}>
                        {pMeta.text}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label={`Delete task ${task.text}`}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
