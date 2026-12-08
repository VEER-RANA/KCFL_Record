import { PlayerManager } from '../components/PlayerManager';

export function PlayersPage() {
  return (
    <section className="panel">
      <div className="panel-heading panel-heading-stack">
        <p className="eyebrow">Player management</p>
        <h2>Saved players roster</h2>
      </div>

      <div className="split-feature-grid">
        <div className="split-feature-content">
          <p className="muted split-feature-subtitle">
            Save your regular players in the database so you can select them directly when adding players to a room.
          </p>
          <PlayerManager />
        </div>

        <div className="split-feature-media">
          <img
            src="/roster-banner.jpg"
            alt="Players gathered around an emerald card table"
            loading="lazy"
          />
        </div>
      </div>
    </section>
  );
}
