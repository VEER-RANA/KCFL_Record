import { PlayerManager } from '../components/PlayerManager';

export function PlayersPage() {
  return (
    <section className="panel">
      <div className="panel-heading">
        <p className="eyebrow">Player management</p>
        <h2>Saved players roster</h2>
        <p className="muted">
          Save your regular players in the database so you can select them directly when adding players to a room.
        </p>
      </div>

      <PlayerManager />
    </section>
  );
}
