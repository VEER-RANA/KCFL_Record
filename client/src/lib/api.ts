import type { GameSettings, GameSnapshot, SavedPlayer } from './types';

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function resolveApiBase(): string {
  const configuredUrl = import.meta.env.VITE_API_URL;

  if (configuredUrl) {
    try {
      const url = new URL(configuredUrl);

      if (typeof window !== 'undefined' && isLoopbackHost(url.hostname) && !isLoopbackHost(window.location.hostname)) {
        url.hostname = window.location.hostname;
      }

      return url.toString().replace(/\/$/, '');
    } catch {
      return configuredUrl.replace(/\/$/, '');
    }
  }

  if (typeof window === 'undefined') {
    return 'http://localhost:4000/api';
  }

  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}:4000/api`;
}

const API_BASE = resolveApiBase();

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    try {
      const errorData = (await response.json()) as { message?: string };
      if (errorData?.message) {
        errorMessage = errorData.message;
      }
    } catch {
      // Ignore JSON parse errors on non-JSON error responses.
    }
    throw new Error(errorMessage);
  }

  return response.json() as Promise<T>;
}

export function createGame(payload: {
  name: string;
  superPlayerName: string;
  settings: GameSettings;
}) {
  return request<{ game: GameSnapshot }>('/games', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function addPlayerToGame(code: string, payload: { playerName: string; color?: string }) {
  return request<{ game: GameSnapshot }>(`/games/${code}/add-player`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function renamePlayer(code: string, payload: { playerId: string; newName: string }) {
  return request<{ game: GameSnapshot }>(`/games/${code}/rename-player`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function removePlayerFromGame(code: string, playerId: string) {
  return request<{ game: GameSnapshot }>(`/games/${code}/players/${playerId}`, {
    method: 'DELETE'
  });
}

export function joinGame(code: string, payload: { playerName: string; color: string }) {
  return request<{ game: GameSnapshot }>(`/games/${code}/join`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchGame(code: string) {
  return request<{ game: GameSnapshot }>(`/games/${code}`);
}

export function submitBid(code: string, payload: { round: number; playerId: string; bid: number; completed: boolean }) {
  return request<{ game: GameSnapshot }>(`/games/${code}/bids`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function extendDistribution(code: string, payload: { rowsToAdd: number }) {
  return request<{ game: GameSnapshot }>(`/games/${code}/distribution/extend`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function endGameRequest(code: string) {
  return request<{ game: GameSnapshot }>(`/games/${code}/end-game`, {
    method: 'POST'
  });
}

export function fetchSavedPlayers() {
  return request<{ players: SavedPlayer[] }>('/players');
}

export function createSavedPlayer(payload: { name: string; defaultColor?: string }) {
  return request<{ player: SavedPlayer }>('/players', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateSavedPlayer(id: string, payload: { name?: string; defaultColor?: string | null }) {
  return request<{ player: SavedPlayer }>(`/players/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function deleteSavedPlayer(id: string) {
  return request<{ deleted: boolean; id: string }>(`/players/${id}`, {
    method: 'DELETE'
  });
}
