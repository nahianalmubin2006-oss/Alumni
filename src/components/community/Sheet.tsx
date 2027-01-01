import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/** A window over the page with a name and a way out. */
export const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-label={title} className="search-list editor" onClose={(e) => e.target === dialog.current && onClose()} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-4">
        <h2 className="display text-2xl font-bold">{title}</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
      </div>
      {children}
    </dialog>
  );
};
