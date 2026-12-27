export type User = {
  id: number; name: string; wins: number; played: number; adFree: boolean; email?: string; verified?: boolean;
  // Progress, worked out by the server (docs/ENGAGEMENT.md).
  coins?: number; frame?: string; freezes?: number;
  xp?: number; level?: number; levelAt?: number; nextAt?: number;
  streak?: number; // days in a row, 0 if it has lapsed
  today?: boolean; // already played today
  gain?: number; bonus?: number; // XP from the last finished game, and its lucky part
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
  startAt?: number; // unix ms of the pending start, 0 if none
};
export type IceServer = { urls: string; username?: string; credential?: string };
export type Friend = { id: number; name: string; online: boolean; room: string; fav?: boolean; streak?: number; today?: boolean; tie?: 'friend' | 'sent' | 'asked' | '' };
export type FriendList = { friends: Friend[]; requests: Friend[]; sent: Friend[]; recent?: Friend[] };
export type Mission = { id: string; text: string; goal: number; have: number; xp: number; done: boolean };
export type ShopItem = { id: string; name: string; kind: string; price: number; owned: boolean };
export type Shop = { coins: number; frame: string; items: ShopItem[]; freezes: number; freezePrice: number; freezeMax: number };
