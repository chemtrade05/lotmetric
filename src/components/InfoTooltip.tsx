import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoTooltipProps {
  text: string;
  label?: string;
}

interface PopoverGeometry {
  width: number;
  left: number;
  placement: 'top' | 'bottom';
}

export function InfoTooltip({ text, label = 'Info' }: InfoTooltipProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [geom, setGeom] = useState<PopoverGeometry>({
    width: 272,
    left: 0,
    placement: 'top',
  });

  const rootRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);

  const open = hovered || pinned;

  useLayoutEffect(() => {
    if (!open) return;

    const recompute = () => {
      const root = rootRef.current;
      if (!root) return;

      const triggerRect = root.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const headerEl = document.querySelector('[data-app-header="true"]');
      const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 64;

      const margin = 12;
      const boxWidth = Math.min(288, Math.max(200, vw - margin * 2));

      // Center over trigger and strictly clamp inside viewport horizontal bounds
      const idealLeft = triggerRect.left + triggerRect.width / 2 - boxWidth / 2;
      const clampedLeft = Math.max(margin, Math.min(vw - boxWidth - margin, idealLeft));
      const relativeLeft = clampedLeft - triggerRect.left;

      const measuredHeight = tooltipRef.current?.offsetHeight || 110;
      const spaceAbove = triggerRect.top - headerBottom - 10;
      const spaceBelow = vh - triggerRect.bottom - 10;

      // Prefer opening above when there is room below the sticky header;
      // flip below when trigger is already right under the sticky header.
      const placement: 'top' | 'bottom' =
        spaceAbove >= measuredHeight || spaceAbove >= spaceBelow ? 'top' : 'bottom';

      setGeom({ width: boxWidth, left: relativeLeft, placement });
    };

    recompute();
    window.addEventListener('resize', recompute);
    return () => {
      window.removeEventListener('resize', recompute);
    };
  }, [open, text]);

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
          ref={tooltipRef}
          role="tooltip"
          style={{ width: `${geom.width}px`, left: `${geom.left}px` }}
          className={`pointer-events-none absolute z-20 block whitespace-normal break-words rounded-[10px] border border-[#3A2E5A] bg-[#1C172D] p-3 text-left font-sans text-xs font-normal tracking-normal normal-case leading-relaxed text-[#DBD4EE] shadow-[0_12px_32px_rgba(4,2,10,0.82)] ${
            geom.placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
