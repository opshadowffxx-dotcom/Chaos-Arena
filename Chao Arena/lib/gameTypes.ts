export type GameStage = 'lobby' | 'countdown' | 'playing' | 'ended';

export type HazardType = 'TILT' | 'ICE' | 'WIND' | 'VANISH';

export interface Vector2D {
  x: number;
  y: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  isEliminated: boolean;
  isHost: boolean;
  isBot?: boolean;
  score: number;
  lastUpdated: number;
  // Visual state for ragdoll falling
  fallProgress?: number; // 0 to 1
  fallRotation?: number;
}

export interface HazardEvent {
  id: string;
  type: HazardType;
  casterId: string;
  timestamp: number;
  durationMs: number;
  // Parameters
  x?: number;        // Target X for Ice or Vanish
  y?: number;        // Target Y for Ice or Vanish
  dirX?: number;     // Direction X for Tilt or Wind
  dirY?: number;     // Direction Y for Tilt or Wind
  radius?: number;   // Radius for Ice or Vanish hole
}

export interface RoomData {
  id: string;
  code: string;
  hostId: string;
  stage: GameStage;
  countdownSeconds: number;
  startedAt?: number;
  winnerId?: string | null;
  players: Record<string, PlayerState>;
  hazards?: Record<string, HazardEvent>;
}

export const HAZARD_CONFIGS: Record<HazardType, {
  name: string;
  description: string;
  cooldownMs: number;
  durationMs: number;
  icon: string;
  key: string;
}> = {
  TILT: {
    name: 'Tilt Platform',
    description: 'Tilts the arena floor sliding all players toward direction',
    cooldownMs: 12000,
    durationMs: 3000,
    icon: 'RotateCcw',
    key: '1',
  },
  ICE: {
    name: 'Ice Patch',
    description: 'Spawns a slippery ice zone at target location',
    cooldownMs: 10000,
    durationMs: 5000,
    icon: 'Snowflake',
    key: '2',
  },
  WIND: {
    name: 'Wind Gust',
    description: 'Blasts a wave pushing surrounding players away',
    cooldownMs: 15000,
    durationMs: 1000,
    icon: 'Wind',
    key: '3',
  },
  VANISH: {
    name: 'Vanish Floor',
    description: 'Causes a section of the arena floor to disappear',
    cooldownMs: 18000,
    durationMs: 2000,
    icon: 'SquareDashed',
    key: '4',
  },
};

export const PLAYER_COLORS = [
  '#FF4757', // Neon Red
  '#2ED573', // Vibrant Mint
  '#1E90FF', // Electric Blue
  '#FFA502', // Sunny Amber
  '#9B59B6', // Deep Violet
  '#FF6B81', // Coral Pink
  '#00D2D3', // Bright Cyan
  '#FFA801', // Gold
];

export const ARENA_RADIUS = 340; // Virtual arena radius in game units
export const PLAYER_RADIUS = 18;
export const MAX_PLAYERS = 8;
