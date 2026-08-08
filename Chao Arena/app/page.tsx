'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Lobby } from '@/components/Lobby';
import { GameCanvas } from '@/components/GameCanvas';
import { UIOverlay } from '@/components/UIOverlay';
import { TouchControls } from '@/components/TouchControls';
import {
  subscribeToRoom,
  leaveRoomInFirebase,
  sendHazardEvent,
  updateGameStage,
  updatePlayerPosition,
} from '@/lib/firebase';
import { RoomData, HazardType, HAZARD_CONFIGS, PLAYER_RADIUS } from '@/lib/gameTypes';

export default function ChaosArenaPage() {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomData | null>(null);

  // Mobile joystick direction
  const [joystickDir, setJoystickDir] = useState({ x: 0, y: 0 });

  // Cooldowns state for hazard tools (remaining milliseconds)
  const [cooldowns, setCooldowns] = useState<Record<HazardType, number>>({
    TILT: 0,
    ICE: 0,
    WIND: 0,
    VANISH: 0,
  });

  // Selected targeting hazard type for Ice or Vanish
  const [selectedTargetHazard, setSelectedTargetHazard] = useState<HazardType | null>(null);

  // Subscribe to Room Updates
  useEffect(() => {
    if (!roomId) return;

    const unsubscribe = subscribeToRoom(roomId, (updatedRoom) => {
      setRoom(updatedRoom);
    });

    return () => unsubscribe();
  }, [roomId]);

  // Host Countdown Tick Sync
  useEffect(() => {
    if (!room || !playerId || room.hostId !== playerId) return;
    if (room.stage !== 'countdown') return;

    let count = room.countdownSeconds ?? 3;
    const interval = setInterval(async () => {
      count -= 1;
      if (count > 0) {
        await updateGameStage(room.id, 'countdown', { countdownSeconds: count });
      } else {
        clearInterval(interval);
        // Reset player positions on platform at match start
        const playerKeys = Object.keys(room.players || {});
        const numPlayers = playerKeys.length;
        const updatedPlayers = { ...room.players };

        playerKeys.forEach((pId, idx) => {
          const angle = (idx / numPlayers) * Math.PI * 2;
          const dist = 140;
          updatedPlayers[pId] = {
            ...updatedPlayers[pId],
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist,
            vx: 0,
            vy: 0,
            isEliminated: false,
          };
        });

        await updateGameStage(room.id, 'playing', {
          players: updatedPlayers,
          winnerId: null,
          hazards: {},
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [room?.stage, room?.hostId, room?.id, playerId]);

  // Cooldown Decrement Loop
  useEffect(() => {
    const timer = setInterval(() => {
      setCooldowns((prev) => {
        let changed = false;
        const next = { ...prev };
        (Object.keys(next) as HazardType[]).forEach((key) => {
          if (next[key] > 0) {
            next[key] = Math.max(next[key] - 100, 0);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 100);

    return () => clearInterval(timer);
  }, []);

  // Handle Joining Room
  const handleJoinSuccess = (newRoomId: string, newPlayerId: string) => {
    setRoomId(newRoomId);
    setPlayerId(newPlayerId);
  };

  // Handle Leaving Room
  const handleLeaveRoom = async () => {
    if (roomId && playerId) {
      await leaveRoomInFirebase(roomId, playerId);
    }
    setRoomId(null);
    setPlayerId(null);
    setRoom(null);
  };

  // Trigger Hazard Tool
  const handleTriggerHazard = useCallback(
    async (
      type: HazardType,
      target?: { x: number; y: number; dirX?: number; dirY?: number }
    ) => {
      if (!roomId || !playerId || !room) return;
      if (cooldowns[type] > 0) return; // Still cooling down

      const cfg = HAZARD_CONFIGS[type];

      // Set Cooldown
      setCooldowns((prev) => ({
        ...prev,
        [type]: cfg.cooldownMs,
      }));

      // Determine hazard parameters
      let eventPayload: any = {
        type,
        casterId: playerId,
        timestamp: Date.now(),
        durationMs: cfg.durationMs,
      };

      if (type === 'TILT') {
        const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
        const a = angles[Math.floor(Math.random() * angles.length)];
        eventPayload.dirX = Math.cos(a);
        eventPayload.dirY = Math.sin(a);
      } else if (type === 'ICE') {
        eventPayload.x = target?.x ?? (Math.random() - 0.5) * 160;
        eventPayload.y = target?.y ?? (Math.random() - 0.5) * 160;
        eventPayload.radius = 85;
      } else if (type === 'WIND') {
        const myP = room.players?.[playerId];
        const casterX = myP?.x || 0;
        const casterY = myP?.y || 0;

        // Apply wind blast force impulse to all nearby players
        Object.entries(room.players || {}).forEach(([pId, p]) => {
          if (pId !== playerId && !p.isEliminated) {
            const dx = p.x - casterX;
            const dy = p.y - casterY;
            const dist = Math.hypot(dx, dy);
            if (dist < 260) {
              const nx = dist === 0 ? 1 : dx / dist;
              const ny = dist === 0 ? 0 : dy / dist;
              const windSpeed = 16 * (1 - dist / 260);

              // Update pushed position & velocity
              updatePlayerPosition(
                room.id,
                pId,
                p.x + nx * 10,
                p.y + ny * 10,
                p.vx + nx * windSpeed,
                p.vy + ny * windSpeed,
                p.isEliminated
              );
            }
          }
        });
      } else if (type === 'VANISH') {
        eventPayload.x = target?.x ?? (Math.random() - 0.5) * 180;
        eventPayload.y = target?.y ?? (Math.random() - 0.5) * 180;
        eventPayload.radius = 75;
      }

      await sendHazardEvent(roomId, eventPayload);
    },
    [roomId, playerId, room, cooldowns]
  );

  // Handle Play Again (Host resets room to lobby or countdown)
  const handlePlayAgain = async () => {
    if (!roomId || !room || room.hostId !== playerId) return;
    await updateGameStage(roomId, 'lobby');
  };

  // If not joined or room state not present, show Lobby
  if (!roomId || !playerId || !room) {
    return (
      <Lobby
        onJoinSuccess={handleJoinSuccess}
        currentRoom={room}
        myPlayerId={playerId}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  // If room stage is 'lobby', render Lobby component in room state
  if (room.stage === 'lobby') {
    return (
      <Lobby
        onJoinSuccess={handleJoinSuccess}
        currentRoom={room}
        myPlayerId={playerId}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  // Otherwise, render Active Match Canvas & UI
  return (
    <div className="relative w-full h-screen overflow-hidden bg-slate-950 font-sans select-none">
      {/* 2D Canvas Game */}
      <GameCanvas
        room={room}
        myPlayerId={playerId}
        joystickDir={joystickDir}
        selectedTargetHazard={selectedTargetHazard}
        onClearTargetHazard={() => setSelectedTargetHazard(null)}
        onTriggerHazard={handleTriggerHazard}
      />

      {/* Touch Joystick for Mobile */}
      <TouchControls onMove={setJoystickDir} />

      {/* UI Overlay */}
      <UIOverlay
        room={room}
        myPlayerId={playerId}
        cooldowns={cooldowns}
        onTriggerHazard={handleTriggerHazard}
        onPlayAgain={handlePlayAgain}
        selectedTargetHazard={selectedTargetHazard}
        onSelectTargetHazard={setSelectedTargetHazard}
      />
    </div>
  );
}
