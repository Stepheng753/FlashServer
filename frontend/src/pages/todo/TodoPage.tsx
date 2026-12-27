import { usePageStyles } from '../../lib/usePageStyles';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import sharedCss from '../../styles/shared.css?inline';
import pageCss from './todo.css?inline';
import { TopNav } from '../../components/TopNav';
import { apiFetch, jsonInit } from '../../lib/api';
import { usePageTitle } from '../../lib/usePageTitle';
import { useToast } from '../../lib/useToast';
import { ArchivedModal } from './ArchivedModal';
import { CategoryColumn } from './CategoryColumn';
import { CategoryModal, type Confirm } from './CategoryModal';
import { ContextMenu, type MenuTarget } from './ContextMenu';
import { moveCategory, moveTask } from './reorder';
import type { TaskActions } from './TaskItem';
import type { Category, Task, View } from './types';

function IconButton(props: { variant: string; tip: string; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`btn ${props.variant} btn-icon`} data-tooltip={props.tip} aria-label={props.label} onClick={props.onClick}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {props.children}
      </svg>
    </button>
  );
}

const BOX = (
  <>
    <polyline points="21 8 21 21 3 21 3 8" /><rect x="1" y="3" width="22" height="5" />
  </>
);

export default function TodoPage() {
  usePageStyles(sharedCss, pageCss);
  usePageTitle('Flash Server - To-Do');
  const [view, setView] = useState<View>('active');
  const [categories, setCategories] = useState<Category[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [archived, setArchived] = useState<Category[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [focused, setFocused] = useState<Set<number>>(new Set());
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [editing, setEditing] = useState<{ category: Category | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [draggedCategory, setDraggedCategory] = useState<string | null>(null);
  const [toast, showToast] = useToast(2500);

  const viewRef = useRef(view);
  viewRef.current = view;
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;
  const draggedTask = useRef<number | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const flip = useRef<Map<string, number> | null>(null);

  const loadArchived = useCallback(async (): Promise<Category[] | null> => {
    try {
      const res = await apiFetch('/api/todo/categories/archived-summary');
      if (!res.ok) return null;
      const list: Category[] = (await res.json()).archived_categories ?? [];
      setArchived(list);
      return list;
    } catch (err) {
      console.error('Error fetching archived categories summary:', err);
      return null;
    }
  }, []);

  const load = useCallback(async () => {
    const requested = viewRef.current;
    try {
      const res = await apiFetch(`/api/todo/items?status=${requested}`);
      if (!res.ok) throw new Error('Failed to fetch tasks');
      const data = await res.json();
      if (requested !== viewRef.current) return;
      setCategories(data.categories ?? []);
      setTasks(data.tasks ?? []);
      setLoaded(true);
      void loadArchived();
    } catch (err) {
      console.error('Error loading tasks:', err);
      showToast('Error loading board data');
    }
  }, [loadArchived, showToast]);

  useEffect(() => {
    void load();
  }, [view, load]);

  // Escape closes modals and the menu; outside clicks, scrolling and resizing close the menu
  useEffect(() => {
    const closeMenu = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      closeMenu();
      setEditing(null);
      setShowArchived(false);
      setConfirm(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('resize', closeMenu);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('resize', closeMenu);
    };
  }, []);

  // Slide tasks from their old position to the new one after a cross-out moves a task down
  useLayoutEffect(() => {
    const before = flip.current;
    if (!before) return;
    flip.current = null;
    const moved: HTMLElement[] = [];
    grid.current?.querySelectorAll<HTMLElement>('.task-item').forEach((item) => {
      const first = before.get(item.dataset.id!);
      const delta = first === undefined ? 0 : first - item.getBoundingClientRect().top;
      if (!delta) return;
      item.style.setProperty('transition', 'none', 'important');
      item.style.transform = `translateY(${delta}px)`;
      moved.push(item);
    });
    if (!moved.length) return;
    void grid.current?.offsetHeight;
    requestAnimationFrame(() =>
      moved.forEach((item) => {
        item.style.setProperty('transition', 'transform 0.45s cubic-bezier(0.2, 0, 0, 1)', 'important');
        item.style.transform = '';
      }),
    );
    window.setTimeout(() => moved.forEach((item) => {
      item.style.removeProperty('transition');
      item.style.removeProperty('transform');
    }), 460);
  }, [tasks]);

  /** Sends a change, then reloads the board and reports the outcome. */
  const change = async (url: string, init: RequestInit, success: string, failure: string) => {
    try {
      await apiFetch(url, init);
      await load();
      showToast(success);
    } catch {
      showToast(failure);
    }
  };

  const toggle = async (task: Task, done: boolean) => {
    let next = tasksRef.current.map((t) => (t.id === task.id ? { ...t, completed: done } : t));
    if (done) {
      flip.current = new Map(
        Array.from(grid.current?.querySelectorAll<HTMLElement>('.task-item') ?? []).map((el) => [el.dataset.id!, el.getBoundingClientRect().top]),
      );
      next = moveTask(next, task.id, task.category, null);
    }
    setTasks(next);
    try {
      if (done) {
        const items = next.filter((t) => t.category === task.category).map((t, i) => ({ id: t.id, display_order: i + 1, category: t.category }));
        await Promise.all([
          apiFetch(`/api/todo/items/${task.id}`, jsonInit('PATCH', { completed: true })),
          apiFetch('/api/todo/reorder', jsonInit('POST', { items })),
        ]);
        showToast('Task crossed out (archiving Mon 2 AM)');
      } else {
        await apiFetch(`/api/todo/items/${task.id}`, jsonInit('PATCH', { completed: false }));
        showToast('Task marked active');
      }
    } catch {
      showToast('Error updating task');
      await load();
    }
  };

  const actions: TaskActions = {
    onMenu: (x, y, task) => setMenu({ x, y, task }),
    onToggle: (task, done) => void toggle(task, done),
    onRename: (task, text) => void change(`/api/todo/items/${task.id}`, jsonInit('PATCH', { text }), 'Task updated', 'Error updating task'),
    onRestore: (task) => void change(`/api/todo/items/${task.id}/restore`, { method: 'POST' }, 'Task restored to active board', 'Error restoring task'),
    onDelete: (task) => void change(`/api/todo/items/${task.id}`, { method: 'DELETE' }, 'Task permanently deleted', 'Error deleting task'),
    onDragStart: (e, task) => {
      draggedTask.current = task.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(task.id));
      const source = e.currentTarget;
      requestAnimationFrame(() => source.classList.add('dragging'));
      // Listened natively: the node can be re-created in another column before the drag ends
      source.addEventListener('dragend', () => {
        source.classList.remove('dragging');
        grid.current?.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'));
        draggedTask.current = null;
      }, { once: true });
    },
  };

  const taskDragOver = (e: DragEvent<HTMLDivElement>, category: string) => {
    const id = draggedTask.current;
    if (id === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const after = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('.task-item')).find((el) => {
      const box = el.getBoundingClientRect();
      return Number(el.dataset.id) !== id && e.clientY < box.top + box.height / 2;
    });
    setTasks((current) => moveTask(current, id, category, after ? Number(after.dataset.id) : null));
  };

  const taskDrop = async (e: DragEvent<HTMLDivElement>, category: string) => {
    e.preventDefault();
    if (draggedTask.current === null) return;
    draggedTask.current = null;
    const items = tasksRef.current.filter((t) => t.category === category).map((t, i) => ({ id: t.id, display_order: i + 1, category }));
    try {
      const res = await apiFetch('/api/todo/reorder', jsonInit('POST', { items }));
      if (!res.ok) throw new Error('Failed to update task order');
      await load();
      showToast('Task order updated');
    } catch (err) {
      console.error('Reorder error:', err);
      showToast('Error updating task order');
      await load();
    }
  };

  const categoryDragStart = (e: DragEvent<HTMLDivElement>, name: string) => {
    draggedTask.current = null; // a task drag cancelled after changing column may never report its end
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `category:${name}`);
    e.dataTransfer.setData('application/x-category', name);
    setDraggedCategory(name);
    e.currentTarget.addEventListener('dragend', () => {
      setDraggedCategory(null);
      const names = categoriesRef.current.map((c) => c.name);
      apiFetch('/api/todo/categories/reorder', jsonInit('POST', { names })).catch(() => {
        showToast('Error saving category order');
        void load();
      });
    }, { once: true });
  };

  const categoryDragOver = (e: DragEvent<HTMLDivElement>, name: string) => {
    if (!draggedCategory || draggedCategory === name) return;
    e.preventDefault();
    const target = e.currentTarget.getBoundingClientRect();
    const source = grid.current?.querySelector('.category-box.cat-dragging')?.getBoundingClientRect();
    const sameRow = source !== undefined && Math.abs(target.top - source.top) < 10;
    const before = sameRow ? e.clientX < target.left + target.width / 2 : e.clientY < target.top + target.height / 2;
    setCategories((current) => moveCategory(current, draggedCategory, name, before));
  };

  const setTags = (tags: { day_tag?: string; size_tag?: string }, success: string, failure: string) => {
    if (!menu) return;
    setMenu(null);
    void change(`/api/todo/items/${menu.task.id}`, jsonInit('PATCH', tags), success, failure);
  };

  const toggleFocus = () => {
    if (!menu) return;
    const next = new Set(focused);
    if (next.delete(menu.task.id)) showToast('Task unfocused');
    else {
      next.add(menu.task.id);
      showToast('Task focused');
    }
    setFocused(next);
    setMenu(null);
  };

  const archiveCompleted = async () => {
    if (view !== 'active' || !tasks.some((t) => t.completed)) {
      showToast('No crossed-out tasks to archive.');
      return;
    }
    try {
      const data = await (await apiFetch('/api/todo/archive-completed', { method: 'POST' })).json();
      showToast(`Archived ${data.archived_count} completed tasks`);
      await load();
    } catch {
      showToast('Error archiving tasks');
    }
  };

  const bulk = (url: string, body: unknown, done: (data: Record<string, number>) => string, failure: string) => async () => {
    try {
      const data = await (await apiFetch(url, jsonInit('POST', body))).json();
      showToast(done(data));
      await load();
    } catch {
      showToast(failure);
    }
  };

  const archiveAll = () => {
    if (view === 'archived') {
      showToast('Already viewing archive.');
      return;
    }
    setConfirm({
      title: 'Archive All Tasks',
      message: 'Are you sure you want to move all active tasks to the archive?',
      buttonClass: 'btn-warning',
      proceed: 'Confirm',
      onConfirm: bulk('/api/todo/archive-all', {}, (d) => `Archived ${d.archived_count} tasks`, 'Error archiving tasks'),
    });
  };

  const deleteAll = () =>
    setConfirm({
      title: 'Delete All Tasks',
      message: `CAUTION: This will permanently delete ${view === 'active' ? 'all active tasks' : 'all archived tasks'}. This action cannot be undone. Proceed?`,
      buttonClass: 'btn-danger',
      proceed: 'Confirm',
      onConfirm: bulk('/api/todo/delete-all', { status: view }, (d) => `Deleted ${d.deleted_count} tasks`, 'Error deleting tasks'),
    });

  const restoreCategory = async (cat: Category) => {
    try {
      const res = await apiFetch(`/api/todo/categories/${cat.id}/restore`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to restore category');
        return;
      }
      showToast(`Category "${cat.name}" restored to active board`);
      await load();
      const remaining = await loadArchived();
      if (remaining && remaining.length === 0) setShowArchived(false);
    } catch (err) {
      console.error('Error restoring category:', err);
      showToast('Error restoring category');
    }
  };

  const openArchived = async () => {
    if (await loadArchived()) setShowArchived(true);
    else showToast('Error loading archived categories');
  };

  const open = tasks.filter((t) => !t.completed).length;
  const badge = !loaded
    ? 'Loading...'
    : view === 'active'
      ? `${open} Active (${tasks.length - open} crossed out)`
      : `${tasks.length} Archived Tasks`;
  const viewLabel = view === 'active' ? 'View Archive' : 'Active Tasks';

  return (
    <>
      <div className="container">
        <TopNav active="todo" home="/todo" title="To-Do Console" subtitle="Flash Server Task Management & Archival" />

        <div className="header-card">
          <div className="header-left">
            <div className="pulse-icon-box">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </div>
            <div className="header-headings">
              <h1>
                To-Do Board <span className="badge-info">{badge}</span>
              </h1>
              <div className="header-subtext">
                <span>Organized across categories in a responsive grid.</span>
              </div>
            </div>
          </div>
          <div className="header-actions">
            <IconButton variant="btn-secondary" tip={viewLabel} label={viewLabel} onClick={() => setView(view === 'active' ? 'archived' : 'active')}>
              {view === 'active' ? (
                <>
                  {BOX}<line x1="10" y1="12" x2="14" y2="12" />
                </>
              ) : (
                <>
                  <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
                </>
              )}
            </IconButton>
            <IconButton variant="btn-warning" tip="Archive Completed (move all crossed-out items to archive)" label="Archive Completed" onClick={() => void archiveCompleted()}>
              {BOX}<polyline points="9 15 11 17 15 13" />
            </IconButton>
            <IconButton variant="btn-secondary" tip="Archive All (all tasks in current view)" label="Archive All" onClick={archiveAll}>
              {BOX}<polyline points="8 13 12 17 16 13" /><line x1="12" y1="11" x2="12" y2="17" />
            </IconButton>
            <IconButton variant="btn-danger" tip="Delete All (all tasks in current view)" label="Delete All" onClick={deleteAll}>
              <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </IconButton>
            <IconButton variant="btn-primary" tip="New Category" label="New Category" onClick={() => setEditing({ category: null })}>
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </IconButton>
          </div>
        </div>

        <div className={`archive-banner${view === 'archived' ? ' active' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {BOX}<line x1="10" y1="12" x2="14" y2="12" />
            </svg>
            <strong>Archive View Active:</strong> Showing active categories and their archived tasks.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {archived.length > 0 && (
              <button className="btn btn-secondary btn-sm" title="View archived categories and their tasks" onClick={() => void openArchived()}>
                📦 Archived Categories{' '}
                <span className="cat-count-badge" style={{ marginLeft: 4, fontSize: '0.72rem', padding: '2px 6px' }}>{archived.length}</span>
              </button>
            )}
            <button className="btn btn-primary btn-sm" onClick={() => setView('active')}>Return to Active Board</button>
          </div>
        </div>

        <div id="todo-grid" ref={grid} className={`todo-grid${focused.size ? ' focus-mode-active' : ''}`}>
          {categories.map((cat) => (
            <CategoryColumn
              key={cat.id}
              category={cat}
              tasks={tasks.filter((t) => t.category === cat.name)}
              view={view}
              focused={focused}
              dragging={draggedCategory === cat.name}
              actions={actions}
              onEdit={() => setEditing({ category: cat })}
              onStatus={async (status) => {
                try {
                  const res = await apiFetch('/api/todo/categories/status', jsonInit('PATCH', { category: cat.name, status }));
                  if (!res.ok) throw new Error('Failed to update category status');
                  setCategories((current) => current.map((c) => (c.id === cat.id ? { ...c, custom_status: status, status_text: status } : c)));
                  showToast(`Status updated for ${cat.name}`);
                } catch (err) {
                  console.error('Error updating category status:', err);
                  showToast('Error updating status');
                  await load();
                }
              }}
              onAdd={async (text) => {
                try {
                  const res = await apiFetch('/api/todo/items', jsonInit('POST', { text, category: cat.name }));
                  if (!res.ok) throw new Error('Failed to create task');
                  showToast('Task added');
                  await load();
                } catch {
                  showToast('Error adding task');
                }
              }}
              onCategoryDragStart={(e) => categoryDragStart(e, cat.name)}
              onCategoryDragOver={(e) => categoryDragOver(e, cat.name)}
              onTaskDragOver={(e) => taskDragOver(e, cat.name)}
              onTaskDrop={(e) => void taskDrop(e, cat.name)}
            />
          ))}
        </div>
      </div>

      {editing && (
        <CategoryModal
          category={editing.category}
          categoryCount={categories.length}
          view={view}
          onClose={() => setEditing(null)}
          onChanged={load}
          onToast={showToast}
          onConfirm={setConfirm}
        />
      )}
      {showArchived && <ArchivedModal categories={archived} onClose={() => setShowArchived(false)} onRestore={(c) => void restoreCategory(c)} />}
      {confirm && (
        <div id="modal-confirm" className="modal-overlay active">
          <div className="modal-content">
            <div className="modal-title">{confirm.title}</div>
            <div className="modal-body">{confirm.message}</div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setConfirm(null)}>Cancel</button>
              <button
                className={`btn ${confirm.buttonClass}`}
                onClick={() => {
                  setConfirm(null);
                  confirm.onConfirm();
                }}
              >
                {confirm.proceed}
              </button>
            </div>
          </div>
        </div>
      )}
      <div id="toast" className={toast.visible ? 'show' : ''}>{toast.message || 'Action completed'}</div>
      <ContextMenu
        target={menu}
        focused={menu ? focused.has(menu.task.id) : false}
        onDay={(name) => {
          const next = menu?.task.day_tag?.trim().toLowerCase() === name.toLowerCase() ? '' : name;
          setTags({ day_tag: next }, next ? `Day tag: ${next}` : 'Day tag removed', 'Error updating tag');
        }}
        onSize={(name) => {
          const next = menu?.task.size_tag?.trim().toLowerCase() === name.toLowerCase() ? '' : name;
          setTags({ size_tag: next }, next ? `Size tag: ${next}` : 'Size tag removed', 'Error updating size tag');
        }}
        onFocus={toggleFocus}
        onClear={() => setTags({ day_tag: '', size_tag: '' }, 'Tags removed', 'Error removing tags')}
      />
    </>
  );
}
