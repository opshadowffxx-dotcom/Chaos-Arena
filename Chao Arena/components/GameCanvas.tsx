'use client';

import React, { useRef, useEffect } from 'react';
import {
  PlayerState,
  RoomData,
  HazardEvent,
  HazardType,
  ARENA_RADIUS,
  PLAYER_RADIUS,
} from '@/lib/gameTypes';
import { updatePlayerPosition, sendHazardEvent, updateGameStage } from '@/lib/firebase';

interface GameCanvasProps {
  room: RoomData;
  myPlayerId: string;
  joystickDir: { x: number; y: number };
  selectedTargetHazard: HazardType | null;
  onClearTargetHazard: () => void;
  onTriggerHazard: (type: HazardType, target?: { x: number; y: number; dirX?: number; dirY?: number }) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  room,
  myPlayerId,
  joystickDir,
  selectedTargetHazard,
  onClearTargetHazard,
  onTriggerHazard,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Keyboard input state
  const keysRef = useRef<Record<string, boolean>>({});

  // Local physics state for smooth client rendering
  const localPlayersRef = useRef<Record<string, {
    x: number;
    y: number;
    vx: number;
    vy: number;
    isEliminated: boolean;
    fallProgress: number;
    fallRotation: number;
    targetX?: number;
    targetY?: number;
  }>>({});

  // Visual particles
  const particlesRef = useRef<Particle[]>([]);

  // Aim cursor position relative to arena center
  const mouseArenaPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Handle keyboard inputs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = true;

      // Hotkey triggers for hazards
      if (['1', '2', '3', '4'].includes(e.key)) {
        if (e.key === '1') onTriggerHazard('TILT');
        if (e.key === '2') onTriggerHazard('ICE');
        if (e.key === '3') onTriggerHazard('WIND');
        if (e.key === '4') onTriggerHazard('VANISH');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [onTriggerHazard]);

  // Sync state from room prop
  useEffect(() => {
    if (!room.players) return;

    Object.values(room.players).forEach((p) => {
      if (!localPlayersRef.current[p.id]) {
        localPlayersRef.current[p.id] = {
          x: p.x || 0,
          y: p.y || 0,
          vx: p.vx || 0,
          vy: p.vy || 0,
          isEliminated: p.isEliminated || false,
          fallProgress: 0,
          fallRotation: 0,
        };
      } else {
        // For remote players, set target for smooth interpolation
        if (p.id !== myPlayerId) {
          const lp = localPlayersRef.current[p.id];
          lp.targetX = p.x;
          lp.targetY = p.y;
          lp.vx = p.vx;
          lp.vy = p.vy;
          if (p.isEliminated) lp.isEliminated = true;
        }
      }
    });
  }, [room.players, myPlayerId]);

  // Spawn visual particle helper
  const addParticles = (x: number, y: number, color: string, count = 6) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 4;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 4,
        color,
        alpha: 1,
        life: 0,
        maxLife: 20 + Math.random() * 15,
      });
    }
  };

  // Main Canvas Render & Game Physics Loop
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();
    let syncTimer = 0;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05); // cap delta time
      lastTime = now;
      syncTimer += dt * 1000;

      // 1. Resize Canvas dynamically
      const width = canvas.parentElement?.clientWidth || window.innerWidth;
      const height = canvas.parentElement?.clientHeight || window.innerHeight;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const centerX = width / 2;
      const centerY = height / 2;
      const scale = Math.min(width, height) / (ARENA_RADIUS * 2.4);

      // Clear Screen
      ctx.fillStyle = '#090d16'; // Deep space dark
      ctx.fillRect(0, 0, width, height);

      // Active hazards list
      const nowTs = Date.now();
      const activeHazards = Object.values(room.hazards || {}).filter(
        (h) => nowTs - h.timestamp <= h.durationMs
      );

      // Check active Tilt hazard
      const tiltHazard = activeHazards.find((h) => h.type === 'TILT');
      let tiltDirX = 0;
      let tiltDirY = 0;
      if (tiltHazard) {
        tiltDirX = tiltHazard.dirX || 1;
        tiltDirY = tiltHazard.dirY || 0;
      }

      // Active Ice patches
      const iceHazards = activeHazards.filter((h) => h.type === 'ICE');

      // Active Vanish floor holes
      const vanishHazards = activeHazards.filter((h) => h.type === 'VANISH');

      // 2. DRAW ARENA PLATFORM
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.scale(scale, scale);

      // Visual platform tilt offset if Tilt hazard is active
      if (tiltHazard) {
        ctx.translate(tiltDirX * 12, tiltDirY * 12);
      }

      // Platform Outer Shadow / Depth
      ctx.beginPath();
      ctx.arc(0, 18, ARENA_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      // Platform Rim Border
      ctx.beginPath();
      ctx.arc(0, 0, ARENA_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.lineWidth = 12;
      ctx.strokeStyle = tiltHazard ? '#f59e0b' : '#334155';
      ctx.stroke();

      // Platform Surface Floor
      ctx.beginPath();
      ctx.arc(0, 0, ARENA_RADIUS - 6, 0, Math.PI * 2);
      ctx.fillStyle = '#1e1b4b'; // Deep Indigo surface
      ctx.fill();

      // Inner Decorative Grid Pattern
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.15)';
      for (let r = 80; r < ARENA_RADIUS; r += 80) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Danger Rim Warning Ring
      ctx.beginPath();
      ctx.arc(0, 0, ARENA_RADIUS - 20, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 12]);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.stroke();
      ctx.setLineDash([]);

      // 3. DRAW HAZARD EFFECTS ON FLOOR
      // Draw Ice Patches
      iceHazards.forEach((ice) => {
        const hX = ice.x || 0;
        const hY = ice.y || 0;
        const r = ice.radius || 85;

        // Shiny icy patch
        const grad = ctx.createRadialGradient(hX, hY, 10, hX, hY, r);
        grad.addColorStop(0, 'rgba(165, 243, 252, 0.7)');
        grad.addColorStop(0.7, 'rgba(34, 211, 238, 0.4)');
        grad.addColorStop(1, 'rgba(6, 182, 212, 0)');

        ctx.beginPath();
        ctx.arc(hX, hY, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(165, 243, 252, 0.6)';
        ctx.stroke();
      });

      // Draw Vanish Floor Holes
      vanishHazards.forEach((v) => {
        const vX = v.x || 0;
        const vY = v.y || 0;
        const r = v.radius || 75;

        // Void hole in floor
        ctx.beginPath();
        ctx.arc(vX, vY, r, 0, Math.PI * 2);
        ctx.fillStyle = '#090d16';
        ctx.fill();

        // Glow ring edge
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
        ctx.stroke();
      });

      // Draw Tilt Direction Arrows on floor
      if (tiltHazard) {
        ctx.save();
        const angle = Math.atan2(tiltDirY, tiltDirX);
        ctx.rotate(angle);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        for (let x = -ARENA_RADIUS + 60; x < ARENA_RADIUS - 60; x += 100) {
          ctx.beginPath();
          ctx.moveTo(x, -30);
          ctx.lineTo(x + 40, 0);
          ctx.lineTo(x, 30);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. PHYSICS UPDATE FOR LOCAL PLAYER & BOTS
      if (room.stage === 'playing') {
        const myLocal = localPlayersRef.current[myPlayerId];
        if (myLocal && !myLocal.isEliminated) {
          // Gather directional input
          let inputX = joystickDir.x;
          let inputY = joystickDir.y;

          if (keysRef.current['a'] || keysRef.current['arrowleft']) inputX -= 1;
          if (keysRef.current['d'] || keysRef.current['arrowright']) inputX += 1;
          if (keysRef.current['w'] || keysRef.current['arrowup']) inputY -= 1;
          if (keysRef.current['s'] || keysRef.current['arrowdown']) inputY += 1;

          // Normalize vector
          const inputLen = Math.hypot(inputX, inputY);
          if (inputLen > 0) {
            inputX /= Math.max(inputLen, 1);
            inputY /= Math.max(inputLen, 1);
          }

          const accel = 0.65;
          myLocal.vx += inputX * accel;
          myLocal.vy += inputY * accel;

          // Apply Tilt Acceleration
          if (tiltHazard) {
            myLocal.vx += tiltDirX * 0.45;
            myLocal.vy += tiltDirY * 0.45;
          }

          // Check if standing on Ice Patch
          let isOnIce = false;
          iceHazards.forEach((ice) => {
            const dist = Math.hypot(myLocal.x - (ice.x || 0), myLocal.y - (ice.y || 0));
            if (dist < (ice.radius || 85)) isOnIce = true;
          });

          // Apply Friction
          const friction = isOnIce ? 0.985 : 0.91;
          myLocal.vx *= friction;
          myLocal.vy *= friction;

          // Move
          myLocal.x += myLocal.vx;
          myLocal.y += myLocal.vy;

          // Check Vanish Floor hole falling
          let isOverHole = false;
          vanishHazards.forEach((v) => {
            const dist = Math.hypot(myLocal.x - (v.x || 0), myLocal.y - (v.y || 0));
            if (dist < (v.radius || 75) - 5) isOverHole = true;
          });

          // Check edge off platform falling
          const distFromCenter = Math.hypot(myLocal.x, myLocal.y);
          if (distFromCenter > ARENA_RADIUS - PLAYER_RADIUS / 2 || isOverHole) {
            // Start falling!
            myLocal.fallProgress = Math.min((myLocal.fallProgress || 0) + dt * 1.5, 1);
            myLocal.fallRotation += dt * 12;

            if (myLocal.fallProgress >= 1) {
              myLocal.isEliminated = true;
              updatePlayerPosition(
                room.id,
                myPlayerId,
                myLocal.x,
                myLocal.y,
                myLocal.vx,
                myLocal.vy,
                true
              );
            }
          }
        }

        // BOT PHYSICS SIMULATION (IF HOST)
        if (room.hostId === myPlayerId) {
          Object.values(room.players || {}).forEach((p) => {
            if (p.isBot) {
              const botLocal = localPlayersRef.current[p.id];
              if (botLocal && !botLocal.isEliminated) {
                // Random bot movement
                if (Math.random() < 0.05) {
                  botLocal.vx += (Math.random() - 0.5) * 2;
                  botLocal.vy += (Math.random() - 0.5) * 2;
                }
                // Steering towards center if near edge
                const botDist = Math.hypot(botLocal.x, botLocal.y);
                if (botDist > ARENA_RADIUS * 0.6) {
                  botLocal.vx -= (botLocal.x / botDist) * 0.5;
                  botLocal.vy -= (botLocal.y / botDist) * 0.5;
                }

                if (tiltHazard) {
                  botLocal.vx += tiltDirX * 0.45;
                  botLocal.vy += tiltDirY * 0.45;
                }

                botLocal.vx *= 0.91;
                botLocal.vy *= 0.91;
                botLocal.x += botLocal.vx;
                botLocal.y += botLocal.vy;

                if (botDist > ARENA_RADIUS - PLAYER_RADIUS / 2) {
                  botLocal.isEliminated = true;
                  updatePlayerPosition(room.id, p.id, botLocal.x, botLocal.y, 0, 0, true);
                }
              }
            }
          });
        }

        // CIRCLE-VS-CIRCLE COLLISIONS BETWEEN ACTIVE PLAYERS
        const playerIds = Object.keys(localPlayersRef.current);
        for (let i = 0; i < playerIds.length; i++) {
          for (let j = i + 1; j < playerIds.length; j++) {
            const p1 = localPlayersRef.current[playerIds[i]];
            const p2 = localPlayersRef.current[playerIds[j]];

            if (!p1 || !p2 || p1.isEliminated || p2.isEliminated) continue;

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy);
            const minDist = PLAYER_RADIUS * 2;

            if (dist < minDist && dist > 0) {
              // Separate overlap
              const overlap = (minDist - dist) / 2;
              const nx = dx / dist;
              const ny = dy / dist;

              p1.x -= nx * overlap;
              p1.y -= ny * overlap;
              p2.x += nx * overlap;
              p2.y += ny * overlap;

              // Elastic momentum collision
              const kx = p1.vx - p2.vx;
              const ky = p1.vy - p2.vy;
              const p = 2 * (nx * kx + ny * ky) / 2;

              p1.vx -= p * nx * 1.2; // Extra bounce factor!
              p1.vy -= p * ny * 1.2;
              p2.vx += p * nx * 1.2;
              p2.vy += p * ny * 1.2;

              // Particle collision spark
              addParticles((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, '#fbbf24', 4);
            }
          }
        }
      }

      // 5. INTERPOLATION FOR REMOTE PLAYERS
      Object.keys(localPlayersRef.current).forEach((id) => {
        if (id !== myPlayerId) {
          const lp = localPlayersRef.current[id];
          if (lp.targetX !== undefined && lp.targetY !== undefined) {
            lp.x += (lp.targetX - lp.x) * 0.25;
            lp.y += (lp.targetY - lp.y) * 0.25;
          }
        }
      });

      // 6. DRAW PARTICLES
      particlesRef.current.forEach((p, idx) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life += 1;
        p.alpha = 1 - p.life / p.maxLife;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.alpha, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(p.alpha, 0);
        ctx.fill();
        ctx.globalAlpha = 1;
      });
      particlesRef.current = particlesRef.current.filter((p) => p.life < p.maxLife);

      // 7. DRAW PLAYERS
      Object.entries(localPlayersRef.current).forEach(([id, pState]) => {
        const playerInfo = room.players?.[id];
        if (!playerInfo) return;

        ctx.save();
        ctx.translate(pState.x, pState.y);

        // Falling animation
        if (pState.fallProgress && pState.fallProgress > 0) {
          const scaleFactor = Math.max(1 - pState.fallProgress, 0);
          ctx.scale(scaleFactor, scaleFactor);
          ctx.rotate(pState.fallRotation || 0);
        }

        if (!pState.isEliminated || (pState.fallProgress && pState.fallProgress < 1)) {
          // Drop shadow under player
          ctx.beginPath();
          ctx.ellipse(0, PLAYER_RADIUS * 0.8, PLAYER_RADIUS * 0.9, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fill();

          // Player Body
          ctx.beginPath();
          ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
          ctx.fillStyle = playerInfo.color || '#3b82f6';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = id === myPlayerId ? '#ffffff' : 'rgba(0,0,0,0.4)';
          ctx.stroke();

          // Expressive Cartoon Eyes
          const speed = Math.hypot(pState.vx, pState.vy);
          ctx.fillStyle = '#ffffff';

          if (pState.fallProgress && pState.fallProgress > 0) {
            // Screaming Eyes >_<
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(-7, -4); ctx.lineTo(-2, 0); ctx.lineTo(-7, 4);
            ctx.moveTo(2, -4); ctx.lineTo(7, 0); ctx.lineTo(2, 4);
            ctx.stroke();
          } else if (speed > 4) {
            // Surprised / Fast Eyes O_O
            ctx.beginPath();
            ctx.arc(-5, -2, 4.5, 0, Math.PI * 2);
            ctx.arc(5, -2, 4.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(-5, -2, 2, 0, Math.PI * 2);
            ctx.arc(5, -2, 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Normal Cute Eyes
            ctx.beginPath();
            ctx.arc(-5, -2, 3.5, 0, Math.PI * 2);
            ctx.arc(5, -2, 3.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(-4, -2, 1.8, 0, Math.PI * 2);
            ctx.arc(6, -2, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }

          // Player Name Label Above
          ctx.restore();
          ctx.save();
          ctx.translate(pState.x, pState.y);
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = '#000000';
          ctx.shadowBlur = 4;
          ctx.fillText(playerInfo.name, 0, -PLAYER_RADIUS - 6);
          ctx.restore();
        } else {
          ctx.restore();
        }
      });

      // 8. TARGETING RETICLE IF TARGET HAZARD IS SELECTED
      if (selectedTargetHazard) {
        ctx.save();
        ctx.translate(mouseArenaPosRef.current.x, mouseArenaPosRef.current.y);

        ctx.beginPath();
        ctx.arc(0, 0, selectedTargetHazard === 'ICE' ? 85 : 75, 0, Math.PI * 2);
        ctx.fillStyle = selectedTargetHazard === 'ICE' ? 'rgba(34, 211, 238, 0.25)' : 'rgba(244, 63, 94, 0.25)';
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = selectedTargetHazard === 'ICE' ? '#22d3ee' : '#f43f5e';
        ctx.stroke();

        ctx.restore();
      }

      ctx.restore(); // Restore main transform scale/translate

      // 9. PUSH LOCAL POSITION TO FIREBASE (CLIENT-AUTHORITATIVE)
      if (syncTimer >= 60 && room.stage === 'playing') {
        syncTimer = 0;
        const myLocal = localPlayersRef.current[myPlayerId];
        if (myLocal) {
          updatePlayerPosition(
            room.id,
            myPlayerId,
            myLocal.x,
            myLocal.y,
            myLocal.vx,
            myLocal.vy,
            myLocal.isEliminated
          );
        }
      }

      // 10. HOST CHECKS FOR MATCH WINNER
      if (room.hostId === myPlayerId && room.stage === 'playing') {
        const aliveList = Object.entries(localPlayersRef.current).filter(
          ([_, p]) => !p.isEliminated
        );
        if (aliveList.length <= 1) {
          const winnerId = aliveList.length === 1 ? aliveList[0][0] : null;
          updateGameStage(room.id, 'ended', { winnerId });
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [room, myPlayerId, joystickDir, selectedTargetHazard]);

  // Track Mouse / Canvas tap position for targeting hazards
  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const width = canvas.width;
    const height = canvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const scale = Math.min(width, height) / (ARENA_RADIUS * 2.4);

    const clientX = e.clientX - rect.left;
    const clientY = e.clientY - rect.top;

    // Convert screen coordinates to arena relative coordinates
    const arenaX = (clientX - centerX) / scale;
    const arenaY = (clientY - centerY) / scale;

    mouseArenaPosRef.current = { x: arenaX, y: arenaY };

    if (e.type === 'pointerdown' && selectedTargetHazard) {
      onTriggerHazard(selectedTargetHazard, { x: arenaX, y: arenaY });
      onClearTargetHazard();
    }
  };

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-slate-950 select-none">
      <canvas
        ref={canvasRef}
        onPointerMove={handleCanvasPointer}
        onPointerDown={handleCanvasPointer}
        className="w-full h-full block cursor-crosshair touch-none"
      />
    </div>
  );
};
