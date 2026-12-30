import type { Level } from './rules';

export type User = {
  id: number; name: string; wins: number; played: number; adFree: boolean; email?: string; verified?: boolean;
  codeSent?: boolean; // only just after sign-up: whether its code could be emailed
  // Progress, worked out by the server (docs/ENGAGEMENT.md).
  coins?: number; frame?: string; freezes?: number;
  xp?: number; level?: number; levelAt?: number; nextAt?: number;
  streak?: number; // days in a row, 0 if it has lapsed
  today?: boolean; // already played today
  gain?: number; bonus?: number; // XP from the last finished game, and its lucky part
  games?: number; // every game recorded for the player; it moves exactly when a game is paid
};
export type GameInfo = { id: string; name: string; desc: string; min: number; max: number };
export type RoomInfo = { id: string; name: string; members: number; max: number; game: string; playing: boolean; auto: boolean };
export type Member = { id: number; name: string; voice: boolean; muted: boolean; away: boolean; bot?: boolean; frame?: string; ready?: boolean };
export type ChatMsg = { from: number; name: string; text: string; ts: number };
export type Room = {
  id: string;
  name: string;
  host: number;
  members: Member[];
  gameId: string;
  players: number[] | null;
  game: any | null; // shape depends on the game; see src/games
  v: number;
  auto?: boolean; solo?: boolean; // an online table: no host, the game starts by itself
  level?: Level; // how well the computer players play
  startAt?: number; // unix ms of the pending start, 0 if none
  rest?: boolean; // between games, waiting to be asked for the next one: nobody touched the last
  idle?: boolean;
  hold?: boolean; // the next game is waiting a moment // no person has touched this game: once over, it did not count
};
export type IceServer = { urls: string; username?: string; credential?: string };
export type Friend = {
  id: number;
  name: string;
  online: boolean;
  room: string;
  reach?: boolean; // shown offline, but an invite can still get to them
  askedMe?: number; // when they last asked me to play and had no answer (unix ms)
  shut?: boolean; // their table has no place for me just now
  fav?: boolean;
  streak?: number;
  today?: boolean;
  lastPlay?: string; // when we last finished a game together (UTC); friends only
  games?: number; // games we have finished together, ever; friends and recent players
  tie?: 'friend' | 'sent' | 'asked' | '';
  declined?: boolean; // recent players only: I turned down their request
};
export type FriendList = {
  friends: Friend[];
  requests: Friend[];
  sent: Friend[];
  recent?: Friend[];
  xp?: number;
  at?: number; // added here: when it was asked for, by this device's clock
};
// start marks a getting-started step: one of the one-time steps a new player sees before daily missions.
export type Mission = { id: string; text: string; goal: number; have: number; xp: number; done: boolean; start?: boolean };
export type ShopItem = { id: string; name: string; kind: string; price: number; owned: boolean };
export type Shop = { coins: number; frame: string; items: ShopItem[]; freezes: number; freezePrice: number; freezeMax: number };

// What the player chose about being seen online and being told things.
export type Settings = { hidden: boolean; invites: boolean; friends: boolean; quiet: boolean };
