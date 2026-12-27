import { useRef, type CSSProperties, type ReactNode } from 'react';

interface Props { id: string; title: ReactNode; width?: number; onClose: () => void; footer: ReactNode; footerStyle?: CSSProperties; children: ReactNode }

/** Closes only when mouse down and up both land on the backdrop. */
export function Modal({ id, title, width, onClose, footer, footerStyle, children }: Props) {
  const downOnBackdrop = useRef(false);
  return (
    <div
      id={id}
      className="modal-backdrop open"
      onMouseDown={(e) => (downOnBackdrop.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (e.target === e.currentTarget && downOnBackdrop.current) onClose();
        downOnBackdrop.current = false;
      }}
    >
      <div className="modal-content" style={width ? { maxWidth: width } : undefined}>
        <div className="modal-header">
          {typeof title === 'string' ? <h3>{title}</h3> : title}
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-footer" style={footerStyle}>{footer}</div>
      </div>
    </div>
  );
}
