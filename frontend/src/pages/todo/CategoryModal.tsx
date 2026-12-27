import { useState } from 'react';
import { apiFetch, jsonInit } from '../../lib/api';
import { ColorPicker, pickedFromHex, type PickedColor } from './ColorPicker';
import { PRESET_COLORS, type Category, type View } from './types';

export interface Confirm {
  title: string;
  message: string;
  buttonClass: string;
  proceed: string;
  onConfirm: () => void;
}

interface Props {
  category: Category | null;
  categoryCount: number;
  view: View;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onToast: (message: string) => void;
  onConfirm: (confirm: Confirm) => void;
}

export function CategoryModal({ category, categoryCount, view, onClose, onChanged, onToast, onConfirm }: Props) {
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState<PickedColor>(
    () => pickedFromHex(category ? category.color || '#005fa3' : PRESET_COLORS[categoryCount % PRESET_COLORS.length]!) ?? pickedFromHex('#005fa3')!,
  );
  const [conflict, setConflict] = useState<{ id: number | null; name: string } | null>(null);
  const status = category?.custom_status || category?.status_text || '';

  /** Runs a request, then closes the modal and reloads on success. */
  const act = async (url: string, init: RequestInit, failure: string, errorToast: string, success: (data: Record<string, number>) => string) => {
    try {
      const res = await apiFetch(url, init);
      const data = await res.json();
      if (!res.ok) {
        onToast(data.error || failure);
        return;
      }
      onClose();
      onToast(success(data));
      await onChanged();
    } catch (err) {
      console.error(errorToast, err);
      onToast(errorToast);
    }
  };

  const submit = async () => {
    const value = name.trim();
    if (!value) {
      onToast('Please enter a category name');
      return;
    }
    const body = { name: value, color: color.hex };
    if (category) {
      await act(`/api/todo/categories/${category.id}`, jsonInit('PATCH', body), 'Failed to update category', 'Error updating category', () => `Category "${value}" updated`);
      return;
    }
    try {
      const res = await apiFetch('/api/todo/categories', jsonInit('POST', body));
      const data = await res.json();
      if (res.status === 409) {
        setConflict({ id: data.category?.id ?? null, name: value });
        onToast(`Category "${value}" is currently archived.`);
        return;
      }
      if (!res.ok) {
        onToast(data.error || 'Failed to create category');
        return;
      }
      onClose();
      onToast(`Category "${value}" created`);
      await onChanged();
    } catch (err) {
      console.error('Error creating category:', err);
      onToast('Error creating category');
    }
  };

  const archiveCategory = () =>
    onConfirm({
      title: 'Archive Category',
      message: `Are you sure you want to archive "${category!.name}"? All of its active tasks will automatically be moved to the archive.`,
      buttonClass: 'btn-danger',
      proceed: 'Archive Category',
      onConfirm: () =>
        void act(`/api/todo/categories/${category!.id}/archive`, { method: 'POST', headers: { 'Content-Type': 'application/json' } }, 'Failed to archive category', 'Error archiving category',
          (data) => `Category "${category!.name}" and ${data.tasks_archived} tasks moved to archive`),
    });

  const archiveTasks = () =>
    onConfirm({
      title: 'Archive All Tasks',
      message: `Are you sure you want to archive all active tasks in "${category!.name}"? The category itself will remain active on the board.`,
      buttonClass: 'btn-warning',
      proceed: 'Archive All Tasks',
      onConfirm: () =>
        void act('/api/todo/archive-all', jsonInit('POST', { category: category!.name }), 'Failed to archive tasks', 'Error archiving tasks',
          (data) => `Archived ${data.archived_count} tasks in "${category!.name}"`),
    });

  const deleteTasks = () =>
    onConfirm({
      title: 'Delete All Archived Tasks',
      message: `Are you sure you want to permanently delete all archived tasks in "${category!.name}"? This action cannot be undone.`,
      buttonClass: 'btn-danger',
      proceed: 'Delete All Tasks',
      onConfirm: () =>
        void act('/api/todo/delete-all', jsonInit('POST', { status: 'archived', category: category!.name }), 'Failed to delete tasks', 'Error deleting tasks',
          (data) => `Deleted ${data.deleted_count} archived tasks in "${category!.name}"`),
    });

  return (
    <div id="modal-add-category" className="modal-overlay active">
      <div className="modal-content">
        <div className="modal-title">
          <span>{category ? `Edit Category: ${category.name}` : '+ Add New Category'}</span>
        </div>
        <div className="modal-body">
          {conflict && (
            <div id="modal-cat-conflict" className="modal-conflict-banner" style={{ display: 'flex' }}>
              <span>Category "{conflict.name}" is currently archived. Would you like to restore it?</span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() =>
                  conflict.id !== null &&
                  void act(`/api/todo/categories/${conflict.id}/restore`, jsonInit('POST', { color: color.hex }), 'Failed to restore category', 'Error restoring category',
                    () => 'Category restored! Previous tasks remain archived.')
                }
              >
                Restore Category
              </button>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="modal-cat-name">Category Name</label>
            <input
              type="text"
              id="modal-cat-name"
              className="form-control"
              placeholder="e.g. Work, Personal, Marketing..."
              maxLength={50}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void submit()}
            />
          </div>
          <ColorPicker color={color} onChange={setColor} onToast={onToast} />
          <div className="form-group">
            <label className="form-label">Live Card Preview</label>
            <div className="cat-preview-box">
              <div className="cat-accent-bar" style={{ backgroundColor: color.hex }} />
              <div className="cat-header">
                <div className="cat-header-left">
                  <div className="cat-color-dot" style={{ backgroundColor: color.hex }} />
                  <div className="cat-title">{name.trim() || 'Category Name'}</div>
                </div>
                <span className="cat-count-badge">0</span>
              </div>
              <div className="cat-status-row">
                <div className="cat-status-left">
                  <span className="cat-status-badge">Status</span>
                  <span className={`cat-status-text ${status ? '' : 'empty'}`}>{status || 'No status set'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="modal-footer" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div className="modal-footer-left" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {category && view === 'active' && (
              <>
                <button type="button" className="btn btn-danger" title="Archive this category and all its tasks" onClick={archiveCategory}>Archive Category</button>
                <button type="button" className="btn btn-warning" title="Move all active tasks in this category to the archive" onClick={archiveTasks}>Archive All Tasks</button>
              </>
            )}
            {category && view === 'archived' && (
              <button type="button" className="btn btn-danger" title="Permanently delete all archived tasks in this category" onClick={deleteTasks}>Delete All Tasks</button>
            )}
          </div>
          <div className="modal-footer-right" style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}>
            <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={() => void submit()}>{category ? 'Save Changes' : 'Create Category'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
