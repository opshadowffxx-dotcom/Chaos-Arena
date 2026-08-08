'use client';

import React, { useState } from 'react';
import {
  createRoomInFirebase,
  joinRoomInFirebase,
  updateGameStage,
  addBotToRoom,
} from '@/lib/firebase';
import { RoomData, PLAYER_COLORS } from '@/lib/gameTypes';
import {
  Users,
  Play,
  ShoppingBag,
  Sparkles,
  Copy,
  Check,
  Bot,
  Swords,
  ShieldAlert,
  X,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface LobbyProps {
  onJoinSuccess: (roomId: string, playerId: string) => void;
  currentRoom: RoomData | null;
  myPlayerId: string | null;
  onLeaveRoom: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  onJoinSuccess,
  currentRoom,
  myPlayerId,
  onLeaveRoom,
}) => {
  const [nickname, setNickname] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [selectedColor, setSelectedColor] = useState(PLAYER_COLORS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);

  // Default nickname if empty
  const getEffectiveName = () => {
    return nickname.trim() || `Player${Math.floor(1000 + Math.random() * 9000)}`;
  };

  const handleCreateRoom = async () => {
    setErrorMsg(null);
    setIsCreating(true);
    try {
      const name = getEffectiveName();
      const createPromise = createRoomInFirebase(name, selectedColor);
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Connection timed out. Please check your Firebase config or network.')), 5000)
      );
      const { roomId, playerId } = await Promise.race([createPromise, timeoutPromise]) as { roomId: string; playerId: string };
      onJoinSuccess(roomId, playerId);
    } catch (err: any) {
      console.error("Firebase Create Room Error:", err);
      setErrorMsg(err.message || 'Failed to create room.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!joinCode.trim()) {
      setErrorMsg('Please enter a 4-letter room code.');
      return;
    }
    setErrorMsg(null);
    setIsJoining(true);
    try {
      const name = getEffectiveName();
      const joinPromise = joinRoomInFirebase(
        joinCode.trim(),
        name,
        selectedColor
      );
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Connection timed out. Please check your Firebase config or network.')), 5000)
      );
      const { roomId, playerId } = await Promise.race([joinPromise, timeoutPromise]) as { roomId: string; playerId: string };
      onJoinSuccess(roomId, playerId);
    } catch (err: any) {
      console.error("Firebase Join Room Error:", err);
      setErrorMsg(err.message || 'Failed to join room.');
    } finally {
      setIsJoining(false);
    }
  };

  const handleCopyCode = () => {
    if (!currentRoom) return;
    navigator.clipboard.writeText(currentRoom.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleStartMatch = async () => {
    if (!currentRoom || !myPlayerId) return;
    const playerList = Object.values(currentRoom.players || {});
    if (playerList.length < 2) {
      setErrorMsg('Need at least 2 players to start a match!');
      return;
    }

    // Trigger countdown
    try {
      await updateGameStage(currentRoom.id, 'countdown', {
        countdownSeconds: 3,
      });
    } catch (err: any) {
      setErrorMsg('Failed to start countdown: ' + err.message);
    }
  };

  const handleAddBot = async () => {
    if (!currentRoom) return;
    const playerList = Object.values(currentRoom.players || {});
    if (playerList.length >= 8) {
      setErrorMsg('Room is full!');
      return;
    }
    const botNames = ['ChaosBot', 'Ragdoll9000', 'TiltMaster', 'IceSlider', 'WindBender', 'VanishGuy'];
    const botName = botNames[Math.floor(Math.random() * botNames.length)];
    const botColor = PLAYER_COLORS[playerList.length % PLAYER_COLORS.length];
    await addBotToRoom(currentRoom.id, botName, botColor);
  };

  const isHost = currentRoom && myPlayerId && currentRoom.hostId === myPlayerId;
  const playerList = currentRoom ? Object.values(currentRoom.players || {}) : [];

  return (
    <div className="relative min-h-screen w-full flex flex-col items-center justify-center p-4 bg-slate-950 text-white select-none overflow-hidden font-sans">
      {/* Background Animated Elements */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.15)_0,transparent_70%)] pointer-events-none" />
      <div className="absolute top-10 left-10 w-72 h-72 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Main Container */}
      <div className="relative z-10 w-full max-w-xl">
        {/* Title / Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold uppercase tracking-widest mb-3">
            <Sparkles className="w-3.5 h-3.5 animate-spin" />
            Physics Battle Royale
          </div>
          <h1 className="text-5xl sm:text-6xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 drop-shadow-md">
            CHAOS ARENA
          </h1>
          <p className="text-slate-400 text-sm mt-2 max-w-md mx-auto">
            Don&apos;t attack directly — tilt the floor, spawn ice, blast winds, and make the ground vanish under your rivals!
          </p>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-sm flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              onClick={() => setErrorMsg(null)}
              className="text-rose-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* IF NOT IN A ROOM: ENTER NICKNAME & CREATE / JOIN */}
        {!currentRoom ? (
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-2xl backdrop-blur-md space-y-6">
            {/* Nickname & Color Selection */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Your Nickname
              </label>
              <input
                type="text"
                maxLength={12}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Enter Nickname..."
                className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-500 font-bold focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition"
              />

              {/* Color Selector */}
              <div className="mt-4">
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                  Player Color
                </label>
                <div className="flex items-center justify-between gap-2">
                  {PLAYER_COLORS.map((color) => (
                    <button
                      key={color}
                      onClick={() => setSelectedColor(color)}
                      style={{ backgroundColor: color }}
                      className={`w-9 h-9 rounded-full transition-all transform ${
                        selectedColor === color
                          ? 'ring-4 ring-white ring-offset-2 ring-offset-slate-900 scale-110 shadow-lg'
                          : 'opacity-70 hover:opacity-100 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <hr className="border-slate-800" />

            {/* Actions: Create or Join */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Create Room Button */}
              <button
                onClick={handleCreateRoom}
                disabled={isCreating}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-base shadow-lg shadow-amber-500/20 hover:shadow-amber-500/30 transition transform active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Swords className="w-5 h-5" />
                <span>{isCreating ? 'Creating...' : 'Create Room'}</span>
              </button>

              {/* Join Room Form */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="CODE"
                  className="w-24 py-3 px-3 text-center rounded-2xl bg-slate-800 border border-slate-700 text-white font-mono font-black uppercase text-lg focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
                />
                <button
                  onClick={handleJoinRoom}
                  disabled={isJoining}
                  className="flex-1 py-3.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-400 font-bold text-base hover:text-white transition transform active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{isJoining ? 'Joining...' : 'Join Code'}</span>
                </button>
              </div>
            </div>

            {/* Footer Buttons: Shop Placeholder */}
            <div className="pt-2 flex items-center justify-center">
              <button
                onClick={() => setShowShopModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-amber-400 text-xs font-semibold border border-slate-700/50 transition cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Shop (Coming Soon)</span>
              </button>
            </div>
          </div>
        ) : (
          /* ROOM LOBBY SCREEN */
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-2xl backdrop-blur-md space-y-6">
            {/* Room Header */}
            <div className="flex items-center justify-between bg-slate-950/60 p-4 rounded-2xl border border-slate-800">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                  Room Code
                </span>
                <span className="text-3xl font-black font-mono tracking-widest text-amber-400">
                  {currentRoom.code}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyCode}
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition flex items-center gap-1.5 text-xs font-bold"
                  title="Copy Room Code"
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
                </button>
                <button
                  onClick={onLeaveRoom}
                  className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 transition text-xs font-bold"
                >
                  Leave
                </button>
              </div>
            </div>

            {/* Player List */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-500" />
                  Joined Players ({playerList.length}/8)
                </span>
                {isHost && playerList.length < 8 && (
                  <button
                    onClick={handleAddBot}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-xs font-bold border border-indigo-500/30 transition cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    + Add Test Bot
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {playerList.map((player) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      player.id === myPlayerId
                        ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                        : 'bg-slate-800/60 border-slate-700/60 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-4 h-4 rounded-full shrink-0 shadow-sm"
                        style={{ backgroundColor: player.color }}
                      />
                      <span className="font-bold text-sm truncate">
                        {player.name} {player.id === myPlayerId && '(You)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {player.isHost && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black tracking-wider uppercase border border-amber-500/30">
                          Host
                        </span>
                      )}
                      {player.isBot && (
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-black tracking-wider uppercase border border-indigo-500/30">
                          Bot
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Start Match / Waiting */}
            <div>
              {isHost ? (
                <button
                  onClick={handleStartMatch}
                  disabled={playerList.length < 2}
                  className={`w-full py-4 rounded-2xl font-black text-lg shadow-xl transition transform active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${
                    playerList.length >= 2
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 shadow-emerald-500/20'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>
                    {playerList.length >= 2
                      ? 'START MATCH'
                      : 'WAITING FOR PLAYERS (MIN 2)'}
                  </span>
                </button>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 text-center">
                  <div className="inline-block animate-bounce mb-1 text-amber-400 font-bold">
                    ⏳
                  </div>
                  <p className="text-slate-300 text-sm font-bold">
                    Waiting for the host to start the match...
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SHOP MODAL PLACEHOLDER */}
      {showShopModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="w-16 h-16 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto text-2xl">
              🛍️
            </div>
            <h3 className="text-2xl font-black text-white">Shop Locked</h3>
            <p className="text-slate-400 text-sm">
              No microtransactions, skins, or pay-to-win items in Chaos Arena v1. All hazards and player colors are 100% free!
            </p>
            <button
              onClick={() => setShowShopModal(false)}
              className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm transition"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
