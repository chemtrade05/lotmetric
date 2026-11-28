import { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  label?: string;
}

export function InfoTooltip({ text, label = 'Info' }: InfoTooltipProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  const open = hovered || pinned;

  useEffect(() => {
    if (!pinned) return;
    const onOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [pinned]);

  return (
    <span
      ref={rootRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPinned((prev) => !prev);
        }}
        className={`inline-flex h-4 w-4 items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#8B6CE8] ${
          open ? 'text-[#C5B6F2]' : 'text-[#7E739E] hover:text-[#C5B6F2]'
        }`}
      >
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.8} />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-0 z-[90] mb-2 w-64 rounded-[10px] border border-[#3A2E5A] bg-[#1C172D] p-3 text-left text-xs font-normal leading-relaxed text-[#DBD4EE] shadow-[0_12px_32px_rgba(4,2,10,0.8)] sm:left-1/2 sm:w-72 sm:-translate-x-1/2"
        >
          {text}
        </span>
      )}
    </span>
  );
}
