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
    if (!game) {
      setEditingPlayerId(null);
      return;
    }

    const currentPlayer = game.players.find((p) => p.id === playerId);
    const trimmed = editingName.trim();

    if (trimmed.length < 2 || trimmed === currentPlayer?.name) {
      setEditingPlayerId(null);
      return;
    }

    try {
      const response = await withLoading('Renaming player...', () =>
        renamePlayer(game.code, { playerId, newName: trimmed })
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
    if (!error) {
      return null;
    }

    return (
      <section className="panel">
        <p className="error-text">{error}</p>
      </section>
    );
  }

  const isFull = game.players.length >= game.settings.playerCount;
  const canStartGame = game.players.length >= 2;
  const isManualNameTooShort = playerName.trim().length === 1;
  const openSeatCount = Math.max(0, game.settings.playerCount - game.players.length);
  const seatFillPercent = Math.min(
    100,
    Math.round((game.players.length / Math.max(1, game.settings.playerCount)) * 100)
  );
  // The local super player is the one who created the game
  const superPlayerId = game.players.find((p) => p.isSuperPlayer)?.id;
  const localPlayerId = typeof window !== 'undefined' ? window.localStorage.getItem(`kcfl-player:${game.code}`) : null;
  const isLocalSuperPlayer = !!localPlayerId && localPlayerId === superPlayerId;

  return (
    <section className="add-players-shell">
      <header className="panel add-players-hero">
        <div className="add-players-hero-info">
          <div className="add-players-eyebrow-row">
            <p className="eyebrow">{game.name}</p>
            <span className="lobby-code-badge">Room #{game.code}</span>
          </div>
          <h2>Add players</h2>
          <div className="seat-progress-wrap" aria-label={`Seats filled: ${game.players.length} of ${game.settings.playerCount}`}>
            <div className="seat-progress-track">
              <div className="seat-progress-fill" style={{ width: `${seatFillPercent}%` }} />
            </div>
            <span className="seat-progress-label">
              {game.players.length} of {game.settings.playerCount} seats filled
            </span>
          </div>
        </div>
      </header>

      {error ? <p className="error-text lobby-error-banner">{error}</p> : null}

      <div className="add-players-grid">
        <div className="panel table-seats-panel">
          <div className="table-seats-header">
            <div>
              <h3>Table seats</h3>
              <p className="muted">Players deal in seat order starting from #1.</p>
            </div>
            <span className={`seat-status-pill ${isFull ? 'is-full' : ''}`}>
              {isFull ? 'Table Full' : `${openSeatCount} open`}
            </span>
          </div>

          <ol className="seat-roster-list">
            {game.players.map((player, index) => {
              const isEditableSuper = isLocalSuperPlayer && player.id === localPlayerId;
              const isEditingThis = isEditableSuper && editingPlayerId === player.id;

              return (
                <li
                  key={player.id}
                  className={`seat-card is-occupied ${player.isSuperPlayer ? 'is-host' : ''}`}
                  style={{ '--seat-color': player.color } as React.CSSProperties}
                >
                  <span className="seat-number" aria-label={`Seat ${index + 1}`}>
                    #{index + 1}
                  </span>
                  <span className="player-dot" style={{ backgroundColor: player.color }} />

                  <div className="seat-player-body">
                    {isEditingThis ? (
                      <input
                        className="player-inline-edit seat-inline-input"
                        value={editingName}
                        minLength={2}
                        maxLength={40}
                        autoFocus
                        aria-label="Super player name"
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => void savePlayerName(player.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            void savePlayerName(player.id);
                          }
                          if (e.key === 'Escape') {
                            setEditingPlayerId(null);
                          }
                        }}
                      />
                    ) : (
                      <strong className="seat-player-name">{player.name}</strong>
                    )}
                    {player.isSuperPlayer && <em className="super-tag">Super Player</em>}
                  </div>

                  <div className="seat-card-actions">
                    {isEditableSuper && !isEditingThis && (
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
                  </div>
                </li>
              );
            })}

            {Array.from({ length: openSeatCount }, (_, offset) => (
              <li key={`open-${offset}`} className="seat-card is-open">
                <span className="seat-number">#{game.players.length + offset + 1}</span>
                <span className="seat-open-dot" aria-hidden="true" />
                <span className="seat-open-text">Open seat — select or add a player</span>
              </li>
            ))}
          </ol>

          <div className="table-seats-footer">
            {isFull ? (
              <p className="room-full-text">✓ Room is full and ready to deal!</p>
            ) : !canStartGame ? (
              <p className="muted">Add at least 2 players to start the game.</p>
            ) : (
              <p className="muted">Ready when you are — or fill the remaining {openSeatCount} seat{openSeatCount === 1 ? '' : 's'}.</p>
            )}

            <button
              type="button"
              onClick={handleStartGame}
              className="start-game-btn lobby-start-btn"
              disabled={!canStartGame}
            >
              Start game →
            </button>
          </div>
        </div>

        <div className="panel add-players-recruit-panel">
          {isFull ? (
            <div className="table-ready-card">
              <div className="table-ready-suits" aria-hidden="true">♠ ♥ ♦ ♣</div>
              <h3>All seats are filled!</h3>
              <p className="muted">
                Everyone is seated at the table. Hit <strong>Start game</strong> to play game.
              </p>
            </div>
          ) : (
            <>
              <div className="saved-picker-section">
                <div className="saved-picker-header">
                  <div>
                    <h3>Quick add from roster</h3>
                    <p className="muted">Tap a saved player to seat them immediately.</p>
                  </div>
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => setShowManager((prev) => !prev)}
                  >
                    {showManager ? 'Hide manager' : 'Manage roster'}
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
                          title={alreadyAdded ? `${saved.name} is already seated` : `Seat ${saved.name}`}
                        >
                          <span
                            className="player-dot"
                            style={{
                              backgroundColor: saved.defaultColor ?? 'transparent',
                              border: saved.defaultColor ? 'none' : '2px dashed rgba(74, 48, 29, 0.4)'
                            }}
                          />
                          <span>{saved.name}</span>
                          {alreadyAdded ? <em className="saved-chip-badge">✓ Seated</em> : <span className="saved-chip-plus">+</span>}
                        </button>
                      );
                    })}
                  </div>
                ) : savedPlayers.length === 0 ? (
                  <p className="muted">
                    No saved players yet. Use &ldquo;Manage roster&rdquo; above or save a new player below.
                  </p>
                ) : (
                  <p className="muted">No saved players match &ldquo;{savedSearch}&rdquo;.</p>
                )}
              </div>

              <div className="recruit-divider" aria-hidden="true">
                <span>or add a new player</span>
              </div>

              <form className="form-grid recruit-manual-form" onSubmit={handleAddPlayer}>
                <label>
                  <span>Player name</span>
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

                <div className="recruit-options-row">
                  <label className="checkbox-row recruit-toggle-pill">
                    <input
                      type="checkbox"
                      checked={chooseColorManually}
                      onChange={(event) => setChooseColorManually(event.target.checked)}
                    />
                    <span>Custom color</span>
                  </label>

                  {chooseColorManually ? (
                    <input
                      type="color"
                      className="saved-player-color-input"
                      value={color}
                      onChange={(event) => setColor(event.target.value)}
                      aria-label="Choose player color"
                    />
                  ) : null}

                  <label className="checkbox-row recruit-toggle-pill">
                    <input
                      type="checkbox"
                      checked={saveToRoster}
                      onChange={(event) => setSaveToRoster(event.target.checked)}
                    />
                    <span>Save to roster</span>
                  </label>
                </div>

                <button type="submit" disabled={loading || playerName.trim().length < 2}>
                  {loading ? 'Adding...' : '+ Add player'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
