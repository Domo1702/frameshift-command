import { useTranslation } from 'react-i18next';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function StudioModal({
  title,
  onClose,
  children,
  actions,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
}) {
  const { t: l10n } = useTranslation('commander');
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`studio-modal${wide ? ' studio-modal-wide' : ''}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label={l10n('studioModal.accessible.close', { title })} onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      <div className="studio-modal-content">{children}</div>
      {actions && <footer>{actions}</footer>}
    </dialog>
  );
}
