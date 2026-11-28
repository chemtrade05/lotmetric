import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface LegalModalProps {
  open: boolean;
  title: string;
  paragraphs: string[];
  closeLabel: string;
  onClose: () => void;
}

export function LegalModal({
  open,
  title,
  paragraphs,
  closeLabel,
  onClose,
}: LegalModalProps) {
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('modal-open');
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onEsc);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#06040C]/82 px-4 py-6 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-xl overflow-hidden rounded-[16px] border border-[#32284E] bg-[#14111F] shadow-[0_24px_64px_rgba(3,2,8,0.9)]"
      >
        <div className="flex items-center justify-between border-b border-[#251E39] px-5 py-4">
          <h2 className="text-base font-bold text-[#F3F0FA]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="rounded-lg border border-[#2C2344] bg-[#100D1A] p-1.5 text-[#8E82AF] hover:border-[#45376B] hover:text-[#F3F0FA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 px-5 py-5 text-sm leading-relaxed text-[#B5ACD0]">
          {paragraphs.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>

        <div className="flex justify-end border-t border-[#231C36] bg-[#100D1A] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[10px] bg-[#241C3D] px-4 py-2 text-xs font-semibold text-[#EFEAFD] hover:bg-[#312652]"
          >
            {closeLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
