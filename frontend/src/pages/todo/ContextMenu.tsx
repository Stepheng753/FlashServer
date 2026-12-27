import { useLayoutEffect, useRef, useState } from 'react';
import { DAYS_OF_WEEK, TASK_SIZES, type Task } from './types';

export interface MenuTarget { x: number; y: number; task: Task }

interface Props {
  target: MenuTarget | null;
  focused: boolean;
  onDay: (name: string) => void;
  onSize: (name: string) => void;
  onFocus: () => void;
  onClear: () => void;
}

const ICON = { width: 12, height: 12, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Option({ label, color, selected, onClick }: { label: string; color: string; selected: boolean; onClick: () => void }) {
  return (
    <div className={`context-menu-item ${selected ? 'selected' : ''}`} onClick={onClick}>
      <div className="context-menu-item-left">
        <span className="context-day-dot" style={{ backgroundColor: color }} />
        <span>{label}</span>
      </div>
      {selected && (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
      )}
    </div>
  );
}

export function ContextMenu({ target, focused, onDay, onSize, onFocus, onClear }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const day = target?.task.day_tag?.trim() ?? '';
  const size = target?.task.size_tag?.trim() ?? '';
  const tagged = Boolean(day || size);

  useLayoutEffect(() => {
    if (!target) return;
    const width = 195;
    const height = ref.current?.offsetHeight || 440;
    setPosition({
      left: Math.max(10, Math.min(target.x, window.innerWidth - width - 10)),
      top: Math.max(10, Math.min(target.y, window.innerHeight - height - 10)),
    });
  }, [target]);

  return (
    <div ref={ref} id="todo-context-menu" className={`todo-context-menu${target ? ' active' : ''}`} style={position} onClick={(e) => e.stopPropagation()}>
      <div className="context-menu-header">
        <svg {...ICON}>
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
        </svg>
        <span>Weekday Tag</span>
      </div>
      <div>
        {DAYS_OF_WEEK.map((d) => (
          <Option key={d.name} label={d.name} color={d.color} selected={day.toLowerCase() === d.name.toLowerCase()} onClick={() => onDay(d.name)} />
        ))}
      </div>
      <div className="context-menu-divider" />
      <div className="context-menu-header">
        <svg {...ICON}><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
        <span>Task Size</span>
      </div>
      <div>
        {TASK_SIZES.map((s) => (
          <Option key={s.name} label={s.name} color={s.color} selected={size.toLowerCase() === s.name.toLowerCase()} onClick={() => onSize(s.name)} />
        ))}
      </div>
      <div className="context-menu-divider" />
      <div className="context-menu-header">
        <svg {...ICON}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /></svg>
        <span>Focus Mode</span>
      </div>
      <div className={`context-menu-item ${focused ? 'selected' : ''}`} onClick={onFocus}>
        <div className="context-menu-item-left">
          <span className="context-day-dot" style={{ backgroundColor: focused ? '#ef4444' : '#3b82f6' }} />
          <span>{focused ? 'Unfocus' : 'Focus'}</span>
        </div>
        <span>
          {focused && (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          )}
        </span>
      </div>
      {tagged && (
        <>
          <div className="context-menu-divider" />
          <div className="context-menu-item clear-tag" onClick={onClear}>
            <div className="context-menu-item-left">
              <svg {...ICON} width="13" height="13"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              <span>Clear All Tags</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
