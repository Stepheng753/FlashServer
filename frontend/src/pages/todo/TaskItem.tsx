import { useRef, useState, type DragEvent, type MouseEvent } from 'react';
import type { Task, View } from './types';

export interface TaskActions {
  onMenu: (x: number, y: number, task: Task) => void;
  onToggle: (task: Task, done: boolean) => void;
  onRename: (task: Task, text: string) => void;
  onRestore: (task: Task) => void;
  onDelete: (task: Task) => void;
  onDragStart: (event: DragEvent<HTMLDivElement>, task: Task) => void;
}

const DOTS = [2, 8, 14].flatMap((cy) => [2, 8].map((cx) => ({ cx, cy })));

function EditInput({ text, onDone }: { text: string; onDone: (value: string | null) => void }) {
  const [value, setValue] = useState(text);
  const done = useRef(false);
  const finish = (result: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(result);
  };
  return (
    <input
      type="text"
      className="form-control edit-task-input"
      style={{ padding: '4px 8px', fontSize: '0.9rem' }}
      value={value}
      autoFocus
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(value);
        if (e.key === 'Escape') finish(null);
      }}
    />
  );
}

export function TaskItem({ task, view, focused, actions }: { task: Task; view: View; focused: boolean; actions: TaskActions }) {
  const [editing, setEditing] = useState(false);
  const hold = useRef<{ timer?: number; fired: boolean }>({ fired: false });
  const release = () => window.clearTimeout(hold.current.timer);
  const active = view === 'active';
  const day = task.day_tag?.trim();
  const size = task.size_tag?.trim();
  const archived = task.status === 'archived';

  const tagMenu = (e: MouseEvent<HTMLSpanElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    actions.onMenu(rect.left, rect.bottom + 4, task);
  };

  return (
    <div
      className={`task-item ${task.completed ? 'completed' : ''} ${archived ? 'archived' : ''} ${focused ? 'is-focused' : ''}`}
      data-id={task.id}
      draggable={active}
      onDragStart={active ? (e) => actions.onDragStart(e, task) : undefined}
      onTouchStart={(e) => {
        const { clientX, clientY } = e.touches[0];
        hold.current.fired = false;
        release();
        hold.current.timer = window.setTimeout(() => {
          hold.current.fired = true;
          actions.onMenu(clientX, clientY, task);
        }, 550);
      }}
      onTouchMove={release}
      onTouchCancel={release}
      onTouchEnd={(e) => {
        release();
        if (hold.current.fired) e.preventDefault(); // the lift must not count as a tap that closes the menu
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        actions.onMenu(e.clientX, e.clientY, task);
      }}
    >
      {active && (
        <div className="drag-handle" title="Drag to reorder" style={{ display: 'inline-flex', alignItems: 'center' }}>
          <svg width="10" height="14" viewBox="0 0 10 16" fill="currentColor">
            {DOTS.map((d) => <circle key={`${d.cx}-${d.cy}`} cx={d.cx} cy={d.cy} r="1.5" />)}
          </svg>
        </div>
      )}
      {active && (
        <div className="task-checkbox-wrap">
          <input
            type="checkbox"
            className="task-checkbox"
            checked={task.completed}
            title={task.completed ? 'Uncross task' : 'Cross out task'}
            onChange={(e) => actions.onToggle(task, e.target.checked)}
          />
        </div>
      )}
      <div className="task-content">
        {editing ? (
          <EditInput
            text={task.text}
            onDone={(value) => {
              setEditing(false);
              const next = value?.trim();
              if (next && next !== task.text) actions.onRename(task, next);
            }}
          />
        ) : (
          <>
            <div className="task-text" title="Double click to edit" onDoubleClick={active ? () => setEditing(true) : undefined}>
              {task.text}
            </div>
            {(day || size || archived) && (
              <div className="task-meta-row">
                {day && (
                  <span className={`day-tag day-tag-${day.toLowerCase()}`} title={`Weekday tag: ${day} (Click or right-click to change)`} onClick={tagMenu}>
                    {day}
                  </span>
                )}
                {size && (
                  <span className={`size-tag size-tag-${size.toLowerCase()}`} title={`Task size: ${size} (Click or right-click to change)`} onClick={tagMenu}>
                    {size}
                  </span>
                )}
                {archived && (
                  <span className="archived-tag">
                    Archived {task.archived_at ? new Date(task.archived_at).toLocaleDateString() : 'Archived'}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <div className="task-actions">
        {view === 'archived' && (
          <button className="task-btn btn-restore-single" title="Restore task" aria-label="Restore task" onClick={() => actions.onRestore(task)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
          </button>
        )}
        <button className="task-btn btn-delete btn-delete-single" title="Delete task" aria-label="Delete task" onClick={() => actions.onDelete(task)}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
