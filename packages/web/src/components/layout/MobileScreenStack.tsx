import React, { useRef, useEffect, useMemo, useState } from 'react';
import { useUIStore } from '../../stores/uiStore';

interface MobileScreenStackProps {
  rootScreen: React.ReactNode;
  screenMap: Readonly<Record<string, (params?: Record<string, string>) => React.ReactNode>>;
}

export function MobileScreenStack({ rootScreen, screenMap }: MobileScreenStackProps) {
  const stack = useUIStore((s) => s.mobileStack);
  // Profiles are portaled above the current screen.
  const mobileStack = useMemo(() => stack.filter((entry) => entry.screen !== 'user-profile'), [stack]);
  const [transitioning, setTransitioning] = useState<'push' | 'pop' | null>(null);
  const [renderStack, setRenderStack] = useState(mobileStack);
  const prevStackRef = useRef(mobileStack);

  useEffect(() => {
    const prevStack = prevStackRef.current;
    const prevLen = prevStack.length;
    const newLen = mobileStack.length;
    prevStackRef.current = mobileStack;

    if (newLen > prevLen) {
      // Push — render new screen off-screen, then animate in on next frame
      setRenderStack(mobileStack);
      setTransitioning('push');
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setTransitioning(null));
      });
      return () => cancelAnimationFrame(frame);
    } else if (newLen === prevLen - 1) {
      // Pop — keep old screen visible during exit animation, then remove
      setTransitioning('pop');
      const timer = setTimeout(() => {
        setRenderStack(mobileStack);
        setTransitioning(null);
      }, 200);
      return () => clearTimeout(timer);
    } else {
      setRenderStack(mobileStack);
      setTransitioning(null);
    }
  }, [mobileStack]);

  return (
    <div className="relative flex-1 overflow-hidden">
      {/* Keep the root mounted so it can be revealed during the return animation. */}
      <div
        className="flex flex-col h-full"
        ref={(element) => { if (element) element.inert = stack.length > 0; }}
      >
        {rootScreen}
      </div>

      {/* Stacked screens */}
      {renderStack.map((entry, index) => {
        const isTop = index === renderStack.length - 1;
        const renderer = screenMap[entry.screen];
        if (!renderer) return null;

        let style: React.CSSProperties = {};
        let className = 'absolute inset-0 bg-surface-base z-10 flex flex-col overflow-hidden';

        if (isTop && transitioning === 'push') {
          // Initial position: off-screen right
          style.transform = 'translateX(100%)';
        } else if (isTop && transitioning === 'pop') {
          // Animate out to the right
          className += ' transition-transform duration-200 ease-out';
          style.transform = 'translateX(100%)';
        } else if (isTop && !transitioning) {
          // Settled position
          className += ' transition-transform duration-200 ease-out';
        }

        const covered = !isTop || stack.at(-1)?.screen === 'user-profile' || transitioning === 'pop';
        return (
          <div
            key={`${entry.screen}-${index}`}
            ref={(element) => { if (element) element.inert = covered; }}
            className={className}
            style={style}
          >
            {renderer(entry.params)}
          </div>
        );
      })}
    </div>
  );
}
