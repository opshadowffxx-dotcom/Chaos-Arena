import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  get,
  onValue,
  push,
  update,
  remove,
  onDisconnect,
  Database,
} from 'firebase/database';
import { PlayerState, RoomData, HazardEvent, GameStage } from './gameTypes';

// ============================================================================
// FIREBASE CONFIGURATION
// Paste your Firebase keys here if needed.
// ============================================================================
export const firebaseConfig = {
  apiKey: "AIzaSyDGMYkQqRE1CUic2PivLTrzZk7ncU65530",
  authDomain: "gametest-9f0e4.firebaseapp.com",
  databaseURL: "https://gametest-9f0e4-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "gametest-9f0e4",
  storageBucket: "gametest-9f0e4.firebasestorage.app",
  messagingSenderId: "914804762845",
  appId: "1:914804762845:web:9ef5d8c5abba7450041334",
  measurementId: "G-FL74E9ZRXS"
};

let app: FirebaseApp;
let db: Database | null = null;

try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  db = getDatabase(app);
} catch (err) {
  console.warn("Firebase initialization warning (will use local fallback if network offline):", err);
}

export { db };

// Helper to generate 4-letter room code
export function generateRoomCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let result = '';
  for (let i = 0; i < 4; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

// Create a new room
export async function createRoomInFirebase(hostName: string, hostColor: string): Promise<{ roomId: string; playerId: string }> {
  const playerId = 'player_' + Math.random().toString(36).substring(2, 9);
  const code = generateRoomCode();
  const roomId = code.toLowerCase();

  const hostPlayer: PlayerState = {
    id: playerId,
    name: hostName,
    color: hostColor,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    isEliminated: false,
    isHost: true,
    score: 0,
    lastUpdated: Date.now(),
  };

  const initialRoom: RoomData = {
    id: roomId,
    code,
    hostId: playerId,
    stage: 'lobby',
    countdownSeconds: 3,
    players: {
      [playerId]: hostPlayer,
    },
  };

  if (db) {
    const roomRef = ref(db, `rooms/${roomId}`);
    await set(roomRef, initialRoom);

    // Set disconnect hook for host
    const playerRef = ref(db, `rooms/${roomId}/players/${playerId}`);
    onDisconnect(playerRef).remove();
  }

  return { roomId, playerId };
}

// Join an existing room
export async function joinRoomInFirebase(
  roomCode: string,
  playerName: string,
  playerColor: string
): Promise<{ roomId: string; playerId: string }> {
  const roomId = roomCode.trim().toLowerCase();
  const playerId = 'player_' + Math.random().toString(36).substring(2, 9);

  if (!db) {
    throw new Error('Database connection unavailable.');
  }

  const roomRef = ref(db, `rooms/${roomId}`);
  const snapshot = await get(roomRef);

  if (!snapshot.exists()) {
    throw new Error(`Room code "${roomCode.toUpperCase()}" not found.`);
  }

  const roomData = snapshot.val() as RoomData;

  if (roomData.stage !== 'lobby') {
    throw new Error('This match has already started.');
  }

  const existingPlayers = roomData.players ? Object.keys(roomData.players) : [];
  if (existingPlayers.length >= 8) {
    throw new Error('Room is full (max 8 players).');
  }

  const newPlayer: PlayerState = {
    id: playerId,
    name: playerName,
    color: playerColor,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    isEliminated: false,
    isHost: false,
    score: 0,
    lastUpdated: Date.now(),
  };

  const newPlayerRef = ref(db, `rooms/${roomId}/players/${playerId}`);
  await set(newPlayerRef, newPlayer);
  onDisconnect(newPlayerRef).remove();

  return { roomId, playerId };
}

// Listen to room updates
export function subscribeToRoom(
  roomId: string,
  onUpdate: (room: RoomData | null) => void
): () => void {
  if (!db) {
    onUpdate(null);
    return () => {};
  }

  const roomRef = ref(db, `rooms/${roomId}`);
  const unsubscribe = onValue(roomRef, (snapshot) => {
    if (snapshot.exists()) {
      onUpdate(snapshot.val() as RoomData);
    } else {
      onUpdate(null);
    }
  }, (error) => {
    console.error("Room subscription error:", error);
  });

  return () => unsubscribe();
}

// Update player position and physics state
export async function updatePlayerPosition(
  roomId: string,
  playerId: string,
  x: number,
  y: number,
  vx: number,
  vy: number,
  isEliminated: boolean
) {
  if (!db) return;
  const playerRef = ref(db, `rooms/${roomId}/players/${playerId}`);
  await update(playerRef, {
    x,
    y,
    vx,
    vy,
    isEliminated,
    lastUpdated: Date.now(),
  });
}

// Trigger a hazard event
export async function sendHazardEvent(
  roomId: string,
  hazard: Omit<HazardEvent, 'id'>
) {
  if (!db) return;
  const hazardsRef = ref(db, `rooms/${roomId}/hazards`);
  const newHazardRef = push(hazardsRef);
  await set(newHazardRef, {
    ...hazard,
    id: newHazardRef.key,
  });
}

// Update game stage (Host only)
export async function updateGameStage(
  roomId: string,
  stage: GameStage,
  additionalData?: Partial<RoomData>
) {
  if (!db) return;
  const roomRef = ref(db, `rooms/${roomId}`);
  await update(roomRef, {
    stage,
    ...additionalData,
  });
}

// Leave room
export async function leaveRoomInFirebase(roomId: string, playerId: string) {
  if (!db) return;
  const playerRef = ref(db, `rooms/${roomId}/players/${playerId}`);
  await remove(playerRef);
}

// Add a simulated bot player (useful for quick testing or host playing solo)
export async function addBotToRoom(roomId: string, botName: string, botColor: string) {
  if (!db) return;
  const botId = 'bot_' + Math.random().toString(36).substring(2, 9);
  const botPlayer: PlayerState = {
    id: botId,
    name: botName,
    color: botColor,
    x: (Math.random() - 0.5) * 100,
    y: (Math.random() - 0.5) * 100,
    vx: 0,
    vy: 0,
    isEliminated: false,
    isHost: false,
    isBot: true,
    score: 0,
    lastUpdated: Date.now(),
  };

  const botRef = ref(db, `rooms/${roomId}/players/${botId}`);
  await set(botRef, botPlayer);
}
