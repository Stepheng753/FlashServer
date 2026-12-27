import { useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { TaskItem, type TaskActions } from './TaskItem';
import type { Category, Task, View } from './types';

function StatusRow({ category, onSave }: { category: Category; onSave: (status: string) => void }) {
  const current = category.custom_status || category.status_text || '';
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const done = useRef(true);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    if (save && value.trim() !== current) onSave(value.trim());
  };
  const start = () => {
    done.current = false;
    setValue(current);
    setEditing(true);
  };
  return (
    <div className="cat-status-row" onDoubleClick={editing ? undefined : start}>
      {editing ? (
        <div className="cat-status-edit-wrap">
          <span className="cat-status-badge">Status</span>
          <input
            type="text"
            className="edit-status-input"
            placeholder="Set category status..."
            value={value}
            autoFocus
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => finish(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                finish(e.key === 'Enter');
              }
            }}
          />
        </div>
      ) : (
        <div className="cat-status-left" title="Double click to edit status">
          <span className="cat-status-badge">Status</span>
          <span className={`cat-status-text ${current ? '' : 'empty'}`}>{current || 'No status set'}</span>
        </div>
      )}
    </div>
  );
}

function QuickAdd({ category, onAdd }: { category: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const submit = () => {
    if (!text.trim()) return;
    setText('');
    input.current?.focus();
    onAdd(text.trim());
  };
  return (
    <div className="cat-quick-add">
      <div className="quick-add-input-wrap">
        <input
          ref={input}
          type="text"
          className="quick-add-input"
          placeholder={`+ Add a task to ${category}...`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <button className="quick-add-btn" title="Add" onClick={submit}>Add</button>
      </div>
    </div>
  );
}

export interface ColumnProps {
  category: Category;
  tasks: Task[];
  view: View;
  focused: Set<number>;
  dragging: boolean;
  actions: TaskActions;
  onEdit: () => void;
  onStatus: (status: string) => void;
  onAdd: (text: string) => void;
  onCategoryDragStart: (event: DragEvent<HTMLDivElement>) => void;
  onCategoryDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onTaskDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onTaskDrop: (event: DragEvent<HTMLDivElement>) => void;
}

export function CategoryColumn(props: ColumnProps) {
  const { category, tasks, view } = props;
  const box = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const setDraggable = (value: boolean) => {
    if (box.current) box.current.draggable = value;
  };
  return (
    <div
      ref={box}
      className={`category-box${props.dragging ? ' cat-dragging' : ''}${over ? ' drag-over-box' : ''}`}
      style={{ '--cat-color': category.color } as CSSProperties}
      data-category={category.name}
      onDragStart={(e) => {
        if (e.target === box.current) props.onCategoryDragStart(e);
      }}
      onDragEnd={() => {
        setDraggable(false);
        setOver(false);
      }}
      onDragOver={props.onCategoryDragOver}
    >
      <div className="cat-accent-bar" />
      {/* Only draggable while grabbing the header, so task dragging is unaffected */}
      <div
        className="cat-header"
        style={{ cursor: 'grab' }}
        title={
          view === 'active'
            ? 'Drag to reorder. Double-click to edit name/color, archive category, or archive all tasks'
            : 'Double-click to edit name/color or delete all archived tasks'
        }
        onMouseDown={() => setDraggable(true)}
        onMouseUp={() => setDraggable(false)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          props.onEdit();
        }}
      >
        <div className="cat-header-left">
          <div className="cat-color-dot" />
          <div className="cat-title">{category.name}</div>
        </div>
        <span className="cat-count-badge">{tasks.length}</span>
      </div>
      <StatusRow category={category} onSave={props.onStatus} />
      <div
        className="task-list"
        data-category={category.name}
        onDragOver={props.onTaskDragOver}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!e.dataTransfer.types.includes('application/x-category')) setOver(true);
        }}
        onDragLeave={(e) => {
          if (!box.current?.contains(e.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(e) => {
          setOver(false);
          props.onTaskDrop(e);
        }}
      >
        {tasks.length === 0 ? (
          <div className="empty-cat-message">No {view} tasks</div>
        ) : (
          tasks.map((task) => (
            <TaskItem key={task.id} task={task} view={view} focused={props.focused.has(task.id)} actions={props.actions} />
          ))
        )}
      </div>
      {view === 'active' && <QuickAdd category={category.name} onAdd={props.onAdd} />}
    </div>
  );
}
