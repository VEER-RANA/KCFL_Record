import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchGame } from '../lib/api';
import { useGlobalLoading } from '../lib/loading';

export function JoinGamePage() {
  const navigate = useNavigate();
  const { withLoading } = useGlobalLoading();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError('Room code is required');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await withLoading('Loading table...', () => fetchGame(trimmedCode));
      navigate(`/game/${trimmedCode}?viewer=true`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Room not found');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="panel">
      <div className="panel-heading panel-heading-stack">
        <p className="eyebrow">Join game</p>
        <h2>Enter room code to watch the live game</h2>
      </div>

      <div className="split-feature-grid">
        <div>
          <form className="form-grid" onSubmit={handleSubmit}>
            <label>
              <span>Room code</span>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                maxLength={6}
                placeholder="e.g., 1234"
                autoFocus
              />
            </label>

            <button type="submit" disabled={loading || !code.trim()}>
              {loading ? 'Joining...' : 'Join room'}
            </button>
          </form>

          {error ? <p className="error-text">{error}</p> : null}
        </div>

        <div className="split-feature-media">
          <img
            src="/join-room-banner.jpg"
            alt="Players welcoming a guest to a live card game table"
            loading="lazy"
          />
        </div>
      </div>
    </section>
  );
}
