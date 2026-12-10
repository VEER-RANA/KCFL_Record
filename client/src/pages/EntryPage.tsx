import { useNavigate } from 'react-router-dom';
import { CreateGamePage } from './CreateGamePage';
import { JoinGamePage } from './JoinGamePage';
import { PlayersPage } from './PlayersPage';

type EntryMode = 'join' | 'create' | 'players';

interface EntryPageProps {
  initialMode: EntryMode;
}

const ENTRY_TABS: ReadonlyArray<{ mode: EntryMode; label: string; path: string }> = [
  { mode: 'join', label: 'Join room', path: '/join' },
  { mode: 'create', label: 'Create game', path: '/create' },
  { mode: 'players', label: 'Players', path: '/players' }
];

export function EntryPage({ initialMode }: EntryPageProps) {
  const navigate = useNavigate();

  return (
    <section className="entry-shell">
      <header className="panel entry-switch-panel">
        <div className="entry-switch-actions" role="tablist" aria-label="Choose room action">
          {ENTRY_TABS.map((tab) => (
            <button
              key={tab.mode}
              type="button"
              className={`entry-switch-btn ${initialMode === tab.mode ? 'active' : ''}`}
              onClick={() => {
                if (initialMode !== tab.mode) {
                  navigate(tab.path);
                }
              }}
              aria-pressed={initialMode === tab.mode}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {initialMode === 'join' ? <JoinGamePage /> : initialMode === 'create' ? <CreateGamePage /> : <PlayersPage />}
    </section>
  );
}
