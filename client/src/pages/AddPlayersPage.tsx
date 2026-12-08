import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  fetchGame,
  addPlayerToGame,
  renamePlayer,
  removePlayerFromGame,
  fetchSavedPlayers,
  createSavedPlayer
} from '../lib/api';
import type { GameSnapshot, SavedPlayer } from '../lib/types';
import { useGlobalLoading } from '../lib/loading';
import { PlayerManager } from '../components/PlayerManager';

export function AddPlayersPage() {
  const navigate = useNavigate();
  const params = useParams();
  const { withLoading } = useGlobalLoading();
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [color, setColor] = useState('#22c55e');
  const [chooseColorManually, setChooseColorManually] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [savedPlayers, setSavedPlayers] = useState<SavedPlayer[]>([]);
  const [savedSearch, setSavedSearch] = useState('');
  const [showManager, setShowManager] = useState(false);
  const [saveToRoster, setSaveToRoster] = useState(false);

  useEffect(() => {
    const code = params.code ?? '';
    if (!code) return;

    async function loadGame() {
      try {
        const [gameResponse, playersResponse] = await withLoading('Loading players...', () =>
          Promise.all([
            fetchGame(code),
            fetchSavedPlayers().catch(() => ({ players: [] as SavedPlayer[] }))
          ])
        );
        setGame(gameResponse.game);
        setSavedPlayers(playersResponse.players);
      } catch (err) {
        setError('Failed to load game');
      }
    }

    void loadGame();
  }, [params.code, withLoading]);

  const currentPlayerNames = useMemo(() => {
    return new Set((game?.players ?? []).map((p) => p.name.trim().toLowerCase()));
  }, [game?.players]);

  const filteredSavedPlayers = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    if (!q) return savedPlayers;
    return savedPlayers.filter((p) => p.name.toLowerCase().includes(q));
  }, [savedPlayers, savedSearch]);

  const handleSelectSavedPlayer = async (saved: SavedPlayer) => {
    if (!game || loading || game.players.length >= game.settings.playerCount) return;
    if (currentPlayerNames.has(saved.name.trim().toLowerCase())) return;

    setLoading(true);
    setError('');

    try {
      const response = await withLoading('Adding player...', () =>
        addPlayerToGame(game.code, {
          playerName: saved.name,
          ...(saved.defaultColor ? { color: saved.defaultColor } : {})
        })
      );
      setGame(response.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add player');
    } finally {
      setLoading(false);
    }
  };

  const handleAddPlayer = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = playerName.trim();
    if (!game || trimmedName.length < 2) return;

    setLoading(true);
    setError('');

    try {
      const response = await withLoading('Loading players...', () =>
        addPlayerToGame(game.code, {
          playerName: trimmedName,
          ...(chooseColorManually ? { color } : {})
        })
      );
      setGame(response.game);

      if (saveToRoster && !savedPlayers.some((p) => p.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
        try {
          const savedRes = await createSavedPlayer({
            name: trimmedName,
            ...(chooseColorManually ? { defaultColor: color } : {})
          });
          setSavedPlayers((prev) => [...prev, savedRes.player].sort((a, b) => a.name.localeCompare(b.name)));
        } catch {
          // Ignore roster save error if player was already added to the room.
        }
      }

      setPlayerName('');
      setColor('#22c55e');
      setChooseColorManually(false);
      setSaveToRoster(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add player');
    } finally {
      setLoading(false);
    }
  };

  const handleStartGame = () => {
    if (game) {
      navigate(`/game/${game.code}`);
    }
  };

  const startEditing = (playerId: string, currentName: string) => {
    setEditingPlayerId(playerId);
    setEditingName(currentName);
  };

  const savePlayerName = async (playerId: string) => {
    if (!game || editingName.trim().length < 2 || editingName.trim() === game.players.find(p => p.id === playerId)?.name) {
      setEditingPlayerId(null);
      return;
    }

    try {
      const response = await withLoading('Renaming player...', () =>
        renamePlayer(game.code, { playerId, newName: editingName.trim() })
      );
      setGame(response.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename player');
    } finally {
      setEditingPlayerId(null);
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    if (!game || loading) return;

    setLoading(true);
    setError('');

    try {
      const response = await withLoading('Removing player...', () =>
        removePlayerFromGame(game.code, playerId)
      );
      setGame(response.game);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove player');
    } finally {
      setLoading(false);
    }
  };

  if (!game) {
    return (
      <section className="panel">
        <p>Loading game...</p>
      </section>
    );
  }

  const isFull = game.players.length >= game.settings.playerCount;
  const canStartGame = game.players.length >= 2;
  const isManualNameTooShort = playerName.trim().length === 1;
  // The local super player is the one who created the game
  const superPlayerId = game.players.find((p) => p.isSuperPlayer)?.id;
  const localPlayerId = typeof window !== 'undefined' ? window.localStorage.getItem(`kcfl-player:${game.code}`) : null;
  const isLocalSuperPlayer = !!localPlayerId && localPlayerId === superPlayerId;

  return (
    <section className="panel">
      <div className="panel-heading">
        <p className="eyebrow">Setup players</p>
        <h2>Add players to your room</h2>
      </div>

      <div className="stack-gap">
        <p className="muted">
          Game: <strong>{game.name}</strong> | Room code: <strong>{game.code}</strong>
        </p>
        <p className="muted">
          Players: {game.players.length} / {game.settings.playerCount}
        </p>
      </div>

      {game.players.length > 0 && (
        <div className="stack-gap">
          <h3>Current players</h3>
          <ol className="ranking-list">
            {game.players.map((player) => (
              <li key={player.id}>
                <span className="player-dot" style={{ backgroundColor: player.color }} />
                {isLocalSuperPlayer && player.id === localPlayerId && editingPlayerId === player.id ? (
                  <input
                    className="player-inline-edit"
                    value={editingName}
                    autoFocus
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={() => void savePlayerName(player.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void savePlayerName(player.id);
                      if (e.key === 'Escape') setEditingPlayerId(null);
                    }}
                  />
                ) : (
                  <strong>{player.name}</strong>
                )}
                {player.isSuperPlayer && <em className="super-tag">Super Player</em>}
                {isLocalSuperPlayer && player.id === localPlayerId && editingPlayerId !== player.id && (
                  <button
                    type="button"
                    className="player-rename-btn"
                    onClick={() => startEditing(player.id, player.name)}
                    title="Rename player"
                    aria-label={`Rename ${player.name}`}
                  >
                    ✏️
                  </button>
                )}
                {!player.isSuperPlayer && (
                  <button
                    type="button"
                    className="player-remove-btn"
                    disabled={loading}
                    onClick={() => void handleRemovePlayer(player.id)}
                    title="Remove player"
                    aria-label={`Remove ${player.name}`}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {!isFull && (
        <>
          <div className="saved-picker-section stack-gap">
            <div className="saved-picker-header">
              <div>
                <h3>Select from saved players</h3>
                <p className="muted">Tap a player to add them directly to the room.</p>
              </div>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setShowManager((prev) => !prev)}
              >
                {showManager ? 'Hide manager' : 'Manage saved players'}
              </button>
            </div>

            {showManager && (
              <div className="saved-picker-manager-box">
                <PlayerManager
                  players={savedPlayers}
                  onPlayersChange={setSavedPlayers}
                  compact
                />
              </div>
            )}

            {savedPlayers.length > 8 && (
              <input
                type="search"
                className="saved-player-search"
                value={savedSearch}
                onChange={(e) => setSavedSearch(e.target.value)}
                placeholder="Filter saved players..."
                aria-label="Filter saved players"
              />
            )}

            {filteredSavedPlayers.length > 0 ? (
              <div className="saved-player-chips" role="group" aria-label="Saved players">
                {filteredSavedPlayers.map((saved) => {
                  const alreadyAdded = currentPlayerNames.has(saved.name.trim().toLowerCase());
                  return (
                    <button
                      key={saved.id}
                      type="button"
                      className={`saved-player-chip ${alreadyAdded ? 'added' : ''}`}
                      disabled={alreadyAdded || loading}
                      onClick={() => void handleSelectSavedPlayer(saved)}
                      title={alreadyAdded ? `${saved.name} is already in the room` : `Add ${saved.name}`}
                    >
                      <span
                        className="player-dot"
                        style={{
                          backgroundColor: saved.defaultColor ?? 'transparent',
                          border: saved.defaultColor ? 'none' : '2px dashed rgba(74, 48, 29, 0.4)'
                        }}
                      />
                      <span>{saved.name}</span>
                      {alreadyAdded ? <em className="saved-chip-badge">✓ Added</em> : <span className="saved-chip-plus">+</span>}
                    </button>
                  );
                })}
              </div>
            ) : savedPlayers.length === 0 ? (
              <p className="muted">
                No saved players yet. Use &ldquo;Manage saved players&rdquo; above or check &ldquo;Also save to player list&rdquo; below.
              </p>
            ) : (
              <p className="muted">No saved players match &ldquo;{savedSearch}&rdquo;.</p>
            )}
          </div>

          <form className="form-grid" onSubmit={handleAddPlayer}>
            <label>
              <span>Or enter player name manually</span>
              <input
                value={playerName}
                onChange={(event) => setPlayerName(event.target.value)}
                placeholder="Enter player name"
                minLength={2}
                maxLength={40}
              />
              {isManualNameTooShort ? (
                <small className="error-text">Player name must be at least 2 characters.</small>
              ) : null}
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={chooseColorManually}
                onChange={(event) => setChooseColorManually(event.target.checked)}
              />
              <span>Choose color manually (otherwise random unique color is assigned)</span>
            </label>

            {chooseColorManually ? (
              <label>
                <span>Color</span>
                <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
              </label>
            ) : null}

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={saveToRoster}
                onChange={(event) => setSaveToRoster(event.target.checked)}
              />
              <span>Also save to player list for future games</span>
            </label>

            <button type="submit" disabled={loading || playerName.trim().length < 2}>
              {loading ? 'Adding...' : 'Add player'}
            </button>
          </form>
        </>
      )}

      {error ? <p className="error-text">{error}</p> : null}

      {isFull && <p className="room-full-text">✓ Room is full!</p>}
      {!canStartGame && <p className="muted">Add at least 2 players to start the game.</p>}

      <button
        type="button"
        onClick={handleStartGame}
        className="start-game-btn"
        disabled={!canStartGame}
      >
        Start game →
      </button>
    </section>
  );
}
