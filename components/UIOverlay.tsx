'use client';

import React, { useState, useEffect } from 'react';
import {
  HazardType,
  HAZARD_CONFIGS,
  PlayerState,
  RoomData,
} from '@/lib/gameTypes';
import {
  RotateCcw,
  Snowflake,
  Wind,
  SquareDashed,
  Trophy,
  Users,
  Eye,
  RefreshCw,
  Skull,
  Zap,
} from 'lucide-react';

interface UIOverlayProps {
  room: RoomData;
  myPlayerId: string;
  cooldowns: Record<HazardType, number>; // remaining ms for each hazard
  onTriggerHazard: (type: HazardType) => void;
  onPlayAgain: () => void;
  selectedTargetHazard?: HazardType | null;
  onSelectTargetHazard?: (type: HazardType | null) => void;
}

export const UIOverlay: React.FC<UIOverlayProps> = ({
  room,
  myPlayerId,
  cooldowns,
  onTriggerHazard,
  onPlayAgain,
  selectedTargetHazard,
  onSelectTargetHazard,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Timer calculation
  useEffect(() => {
    if (room.stage !== 'playing') {
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [room.stage]);

  const players = Object.values(room.players || {});
  const myPlayer = room.players?.[myPlayerId];
  const isEliminated = myPlayer?.isEliminated || false;
  const isHost = room.hostId === myPlayerId;

  const alivePlayers = players.filter((p) => !p.isEliminated);
  const winnerPlayer = room.winnerId ? room.players?.[room.winnerId] : null;

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const hazardIcons: Record<HazardType, React.ReactNode> = {
    TILT: <RotateCcw className="w-5 h-5 sm:w-6 sm:h-6" />,
    ICE: <Snowflake className="w-5 h-5 sm:w-6 sm:h-6" />,
    WIND: <Wind className="w-5 h-5 sm:w-6 sm:h-6" />,
    VANISH: <SquareDashed className="w-5 h-5 sm:w-6 sm:h-6" />,
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-30 flex flex-col justify-between p-4 select-none font-sans">
      {/* TOP BAR */}
      <div className="flex items-start justify-between w-full gap-4">
        {/* Left: Room Info */}
        <div className="bg-slate-900/80 border border-slate-800 backdrop-blur-md px-3 py-2 rounded-2xl flex items-center gap-2 pointer-events-auto shadow-lg">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-mono font-bold text-slate-300">
            ROOM: <span className="text-amber-400">{room.code}</span>
          </span>
        </div>

        {/* Center: Round Timer */}
        {room.stage === 'playing' && (
          <div className="bg-slate-900/90 border border-slate-800 backdrop-blur-md px-5 py-2 rounded-2xl flex items-center gap-2 shadow-xl">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">
              ROUND TIME
            </span>
            <span className="text-xl font-black font-mono text-white">
              {formatTime(elapsedSeconds)}
            </span>
          </div>
        )}

        {/* Right: Leaderboard / Alive Status */}
        <div className="bg-slate-900/80 border border-slate-800 backdrop-blur-md p-3 rounded-2xl max-w-xs w-48 pointer-events-auto shadow-lg">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 border-b border-slate-800 pb-1.5">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-500" /> Players
            </span>
            <span className="text-amber-400 font-mono">
              {alivePlayers.length}/{players.length} Alive
            </span>
          </div>

          <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
            {players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between text-xs py-0.5 font-semibold ${
                  p.isEliminated ? 'text-slate-500 line-through' : 'text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="truncate">
                    {p.name} {p.id === myPlayerId && '(You)'}
                  </span>
                </div>
                {p.isEliminated ? (
                  <Skull className="w-3.5 h-3.5 text-rose-500/70 shrink-0" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* COUNTDOWN OVERLAY */}
      {room.stage === 'countdown' && (
        <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-40 pointer-events-auto">
          <div className="text-center space-y-2 animate-bounce">
            <span className="text-2xl font-bold text-amber-400 tracking-widest uppercase block">
              GET READY!
            </span>
            <div className="text-8xl sm:text-9xl font-black text-white drop-shadow-[0_0_35px_rgba(245,158,11,0.6)]">
              {room.countdownSeconds > 0 ? room.countdownSeconds : 'CHAOS!'}
            </div>
          </div>
        </div>
      )}

      {/* SPECTATOR OVERLAY (WHEN ELIMINATED & GAME STILL PLAYING) */}
      {room.stage === 'playing' && isEliminated && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-rose-950/90 border border-rose-500/50 backdrop-blur-md px-5 py-2.5 rounded-full shadow-2xl flex items-center gap-3 text-rose-200 text-sm font-bold pointer-events-auto animate-pulse">
          <Eye className="w-5 h-5 text-rose-400" />
          <span>You were knocked out! Spectating match...</span>
        </div>
      )}

      {/* BOTTOM RIGHT: HAZARD TOOL BUTTONS */}
      {room.stage === 'playing' && !isEliminated && (
        <div className="flex flex-col items-end gap-2 self-end pointer-events-auto">
          {/* Aiming hint if target hazard selected */}
          {selectedTargetHazard && (
            <div className="bg-amber-500/20 border border-amber-500/50 text-amber-300 text-xs font-bold px-3 py-1.5 rounded-full backdrop-blur-md animate-pulse">
              Click/Tap arena to place {HAZARD_CONFIGS[selectedTargetHazard].name}!
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-900/90 border border-slate-800 p-2.5 rounded-3xl backdrop-blur-md shadow-2xl">
            {(Object.keys(HAZARD_CONFIGS) as HazardType[]).map((type) => {
              const cfg = HAZARD_CONFIGS[type];
              const remainingMs = cooldowns[type] || 0;
              const isCoolingDown = remainingMs > 0;
              const cooldownPct = isCoolingDown
                ? (remainingMs / cfg.cooldownMs) * 100
                : 0;

              const isTargetType = type === 'ICE' || type === 'VANISH';
              const isSelected = selectedTargetHazard === type;

              return (
                <button
                  key={type}
                  onClick={() => {
                    if (isCoolingDown) return;
                    if (isTargetType) {
                      if (isSelected) {
                        onSelectTargetHazard?.(null);
                      } else {
                        onSelectTargetHazard?.(type);
                      }
                    } else {
                      onTriggerHazard(type);
                    }
                  }}
                  disabled={isCoolingDown}
                  className={`relative overflow-hidden w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex flex-col items-center justify-center p-1 transition transform active:scale-95 cursor-pointer border ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-white ring-4 ring-amber-400/50'
                      : isCoolingDown
                      ? 'bg-slate-800/80 text-slate-500 border-slate-700/50 cursor-not-allowed'
                      : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-600 hover:border-amber-400 shadow-md'
                  }`}
                >
                  {/* Cooldown Overlay */}
                  {isCoolingDown && (
                    <div
                      className="absolute inset-0 bg-slate-950/80 backdrop-blur-[1px] transition-all duration-100"
                      style={{ height: `${cooldownPct}%` }}
                    />
                  )}

                  {/* Hotkey Tag */}
                  <span className="absolute top-1 left-1.5 text-[10px] font-mono font-black opacity-60">
                    [{cfg.key}]
                  </span>

                  <div className="relative z-10 mb-0.5">
                    {hazardIcons[type]}
                  </div>

                  <span className="relative z-10 text-[10px] font-bold truncate max-w-full px-1 text-center leading-tight">
                    {cfg.name}
                  </span>

                  {isCoolingDown && (
                    <span className="absolute z-20 text-xs font-mono font-black text-amber-400">
                      {Math.ceil(remainingMs / 1000)}s
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* WIN SCREEN OVERLAY */}
      {room.stage === 'ended' && (
        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center z-50 pointer-events-auto p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-md w-full text-center space-y-6 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 flex items-center justify-center mx-auto shadow-xl shadow-amber-500/20">
              <Trophy className="w-10 h-10" />
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-amber-400 block mb-1">
                VICTORY!
              </span>
              <h2 className="text-3xl font-black text-white truncate">
                {winnerPlayer ? winnerPlayer.name : 'Nobody'} Wins!
              </h2>
              <p className="text-slate-400 text-sm mt-1">
                Last player standing on the Chaos Arena platform!
              </p>
            </div>

            {isHost ? (
              <button
                onClick={onPlayAgain}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-lg shadow-lg shadow-amber-500/20 transition transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <Zap className="w-5 h-5 fill-current" />
                <span>PLAY AGAIN</span>
              </button>
            ) : (
              <div className="text-slate-400 text-sm font-semibold italic">
                Waiting for host to restart match...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
