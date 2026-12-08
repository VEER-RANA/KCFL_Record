import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  createSavedPlayer,
  deleteSavedPlayer,
  fetchSavedPlayers,
  updateSavedPlayer
} from '../lib/api';
import type { SavedPlayer } from '../lib/types';

interface PlayerManagerProps {
  players?: SavedPlayer[];
  onPlayersChange?: (players: SavedPlayer[]) => void;
  compact?: boolean;
}

export function PlayerManager({ players: externalPlayers, onPlayersChange, compact = false }: PlayerManagerProps) {
  const [internalPlayers, setInternalPlayers] = useState<SavedPlayer[]>([]);
  const [loadingList, setLoadingList] = useState(externalPlayers === undefined);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [newName, setNewName] = useState('');
  const [useDefaultColor, setUseDefaultColor] = useState(false);
  const [newColor, setNewColor] = useState('#22c55e');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUseColor, setEditUseColor] = useState(false);
  const [editColor, setEditColor] = useState('#22c55e');
  const [savingEdit, setSavingEdit] = useState(false);

  const players = externalPlayers ?? internalPlayers;

  const setPlayers = (updater: (prev: SavedPlayer[]) => SavedPlayer[]) => {
    const next = updater(players).sort((a, b) => a.name.localeCompare(b.name));
    if (externalPlayers === undefined) {
      setInternalPlayers(next);
    }
    onPlayersChange?.(next);
  };

  useEffect(() => {
    if (externalPlayers !== undefined) {
      setLoadingList(false);
      return;
    }

    let cancelled = false;
    async function load() {
      try {
        const res = await fetchSavedPlayers();
        if (!cancelled) {
          setInternalPlayers(res.players);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load saved players');
        }
      } finally {
        if (!cancelled) {
          setLoadingList(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [externalPlayers]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return players;
    return players.filter((p) => p.name.toLowerCase().includes(q));
  }, [players, search]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await createSavedPlayer({
        name: trimmed,
        ...(useDefaultColor ? { defaultColor: newColor } : {})
      });
      setPlayers((prev) => [...prev, res.player]);
      setNewName('');
      setUseDefaultColor(false);
      setNewColor('#22c55e');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save player');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (player: SavedPlayer) => {
    setEditingId(player.id);
    setEditName(player.name);
    setEditUseColor(Boolean(player.defaultColor));
    setEditColor(player.defaultColor ?? '#22c55e');
    setError('');
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;

    setSavingEdit(true);
    setError('');
    try {
      const res = await updateSavedPlayer(id, {
        name: trimmed,
        defaultColor: editUseColor ? editColor : null
      });
      setPlayers((prev) => prev.map((p) => (p.id === id ? res.player : p)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update player');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (player: SavedPlayer) => {
    setError('');
    try {
      await deleteSavedPlayer(player.id);
      setPlayers((prev) => prev.filter((p) => p.id !== player.id));
      if (editingId === player.id) {
        setEditingId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete player');
    }
  };

  return (
    <div className={compact ? 'player-manager-compact' : 'player-manager'}>
      <form className="form-grid" onSubmit={handleCreate}>
        <label>
          <span>Player name</span>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Enter player name to save"
            minLength={2}
            maxLength={40}
          />
          {newName.trim().length === 1 ? (
            <small className="error-text">Player name must be at least 2 characters.</small>
          ) : null}
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={useDefaultColor}
            onChange={(e) => setUseDefaultColor(e.target.checked)}
          />
          <span>Set default color (optional)</span>
        </label>

        {useDefaultColor ? (
          <label>
            <span>Default color</span>
            <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} />
          </label>
        ) : null}

        <button type="submit" disabled={submitting || newName.trim().length < 2}>
          {submitting ? 'Saving...' : 'Save player'}
        </button>
      </form>

      {error ? <p className="error-text">{error}</p> : null}

      <div className="saved-players-list-section">
        <div className="saved-players-list-header">
          <h3>Saved players ({players.length})</h3>
          {players.length > 5 ? (
            <input
              type="search"
              className="saved-player-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved players..."
              aria-label="Search saved players"
            />
          ) : null}
        </div>

        {loadingList ? (
          <p className="muted">Loading saved players...</p>
        ) : filteredPlayers.length === 0 ? (
          <p className="muted">
            {players.length === 0
              ? 'No saved players yet. Add your regular players above to select them quickly in any game.'
              : 'No saved players match your search.'}
          </p>
        ) : (
          <ul className="saved-player-rows">
            {filteredPlayers.map((player) => {
              const isEditing = editingId === player.id;
              return (
                <li key={player.id} className="saved-player-row">
                  {isEditing ? (
                    <div className="saved-player-edit-form">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveEdit(player.id);
                          }
                          if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        minLength={2}
                        maxLength={40}
                        autoFocus
                      />
                      <label className="checkbox-row saved-player-color-toggle">
                        <input
                          type="checkbox"
                          checked={editUseColor}
                          onChange={(e) => setEditUseColor(e.target.checked)}
                        />
                        <span>Color</span>
                      </label>
                      {editUseColor ? (
                        <input
                          type="color"
                          className="saved-player-color-input"
                          value={editColor}
                          onChange={(e) => setEditColor(e.target.value)}
                          aria-label={`Default color for ${player.name}`}
                        />
                      ) : null}
                      <div className="saved-player-row-actions">
                        <button
                          type="button"
                          className="secondary-btn"
                          disabled={savingEdit || editName.trim().length < 2}
                          onClick={() => void handleSaveEdit(player.id)}
                        >
                          {savingEdit ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="saved-player-info">
                        <span
                          className="player-dot"
                          style={{
                            backgroundColor: player.defaultColor ?? 'transparent',
                            border: player.defaultColor ? 'none' : '2px dashed rgba(74, 48, 29, 0.4)'
                          }}
                          title={player.defaultColor ? `Default color: ${player.defaultColor}` : 'Random color'}
                        />
                        <strong>{player.name}</strong>
                        <span className="muted saved-player-color-label">
                          {player.defaultColor ? player.defaultColor : 'Auto color'}
                        </span>
                      </div>
                      <div className="saved-player-row-actions">
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => startEdit(player)}
                          aria-label={`Edit ${player.name}`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="danger-btn"
                          onClick={() => void handleDelete(player)}
                          aria-label={`Delete ${player.name}`}
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
