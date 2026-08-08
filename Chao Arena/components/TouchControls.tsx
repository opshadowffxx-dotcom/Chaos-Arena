'use client';

import React, { useRef, useState, useEffect } from 'react';

interface TouchControlsProps {
  onMove: (dir: { x: number; y: number }) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ onMove }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeTouchId, setActiveTouchId] = useState<number | null>(null);
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [isTouchDevice] = useState(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  if (!isTouchDevice) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (activeTouchId !== null) return;
    const touch = e.changedTouches[0];
    setActiveTouchId(touch.identifier);
    updateJoystick(touch.clientX, touch.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === activeTouchId) {
        updateJoystick(touch.clientX, touch.clientY);
        break;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === activeTouchId) {
        setActiveTouchId(null);
        setKnobPos({ x: 0, y: 0 });
        onMove({ x: 0, y: 0 });
        break;
      }
    }
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const maxRadius = rect.width / 2;
    const distance = Math.hypot(dx, dy);

    if (distance === 0) {
      setKnobPos({ x: 0, y: 0 });
      onMove({ x: 0, y: 0 });
      return;
    }

    const clampedDist = Math.min(distance, maxRadius);
    const nx = dx / distance;
    const ny = dy / distance;

    setKnobPos({
      x: nx * clampedDist,
      y: ny * clampedDist,
    });

    onMove({
      x: (nx * clampedDist) / maxRadius,
      y: (ny * clampedDist) / maxRadius,
    });
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="fixed bottom-8 left-8 w-32 h-32 rounded-full bg-slate-900/60 border-2 border-slate-700/80 backdrop-blur-sm touch-none flex items-center justify-center z-40 select-none shadow-2xl"
    >
      {/* Outer Ring */}
      <div className="w-16 h-16 rounded-full border border-slate-600/50 pointer-events-none" />

      {/* Knob */}
      <div
        className="absolute w-12 h-12 rounded-full bg-gradient-to-tr from-amber-500 to-orange-400 shadow-lg border border-white/40 pointer-events-none transition-transform duration-75"
        style={{
          transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
        }}
      />
    </div>
  );
};
