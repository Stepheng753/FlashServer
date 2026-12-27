import type { Category } from './types';

export function ArchivedModal({ categories, onClose, onRestore }: { categories: Category[]; onClose: () => void; onRestore: (c: Category) => void }) {
  return (
    <div id="modal-archived-categories" className="modal-overlay active">
      <div className="modal-content modal-archived-content">
        <div className="modal-header-row">
          <div className="modal-title" style={{ borderBottom: 'none', padding: 0 }}>
            <span>📦 Archived Categories & Tasks</span>
          </div>
          <button type="button" className="modal-close-icon" title="Close" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="modal-body modal-archived-body">
          <div className="archived-modal-subtext">
            Categories that have been archived are hidden from the active board. Restoring a category reactivates it on the
            active board while keeping its historical tasks archived.
          </div>
          <div className="archived-scroll-list">
            {categories.length === 0 && <div className="empty-archived-message">No archived categories exist at this time.</div>}
            {categories.map((cat) => {
              const tasks = cat.tasks ?? [];
              const pill = (
                <>
                  <span className="archived-cat-pill-dot" style={{ backgroundColor: cat.color }} />
                  {cat.name}
                </>
              );
              return (
                <div className="archived-cat-group" key={cat.id}>
                  <div className="archived-cat-group-header">
                    <div className="archived-cat-title-wrap">
                      <span className="archived-cat-pill" style={{ fontSize: '0.88rem' }}>{pill}</span>
                      <span className="archived-cat-task-count">({tasks.length} {tasks.length === 1 ? 'task' : 'tasks'})</span>
                    </div>
                    <button type="button" className="btn-restore-cat" title="Restore category to active board (tasks remain archived)" onClick={() => onRestore(cat)}>
                      <span>↩️</span> Restore Category
                    </button>
                  </div>
                  {tasks.length === 0 ? (
                    <div className="empty-archived-message" style={{ padding: 14, fontSize: '0.82rem' }}>No archived tasks in this category.</div>
                  ) : (
                    <ul className="archived-cat-tasks-list">
                      {tasks.map((t) => (
                        <li className="archived-task-item" key={t.id}>
                          <div className="archived-task-left">
                            <span className="archived-cat-pill">{pill}</span>
                            <span className="archived-task-text">{t.text}</span>
                          </div>
                          <span className="archived-task-date">Archived</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
