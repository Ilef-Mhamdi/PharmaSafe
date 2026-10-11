// src/components/layout/FitToScreen.tsx
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Centers its children and scales them down (never up) so they always fit
 * inside the available area. Nothing scrolls, whatever the screen height.
 */
export function FitToScreen({
  children,
  className = "max-w-xl",
}: {
  children: ReactNode;
  className?: string;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const fit = () => {
      const availH = outer.clientHeight - 16; // small breathing room top/bottom
      const availW = outer.clientWidth - 32; // matches px-4
      const h = inner.offsetHeight; // offset sizes ignore transforms, so no loop
      const w = inner.offsetWidth;
      if (!h || !w) return;
      setScale(Math.min(1, availH / h, availW / w));
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={outerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden px-4"
    >
      <div
        ref={innerRef}
        style={{ transform: `scale(${scale})`, transformOrigin: "center center" }}
        className={`w-full ${className}`}
      >
        {children}
      </div>
    </div>
  );
}