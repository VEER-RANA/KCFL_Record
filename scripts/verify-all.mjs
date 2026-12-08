import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const API_BASE = process.env.API_URL ?? 'http://localhost:4000/api';
const SOCKET_URL = process.env.SOCKET_URL ?? 'http://localhost:4000';

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
    ...options
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    // ignore non-json
  }
  return { status: response.status, data };
}

function connectSocket() {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_URL, { transports: ['websocket'] });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connection timed out'));
    }, 5000);

    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function run() {
  const suffix = Date.now();
  let savedPlayerId = null;

  try {
    // 1. Health check
    const health = await api('/health');
    assert.equal(health.status, 200, 'Health check failed');
    assert.equal(health.data?.ok, true, 'Health payload not ok');
    console.log('✓ 1. Health check passed');

    // 2. Saved Players CRUD & 1-char validation
    const badSaved = await api('/players', {
      method: 'POST',
      body: JSON.stringify({ name: ' A ' })
    });
    assert.equal(badSaved.status, 400, 'Expected 400 for 1-char saved player');

    const savedName = `TestPlayer_${suffix}`;
    const createdSaved = await api('/players', {
      method: 'POST',
      body: JSON.stringify({ name: savedName, defaultColor: '#22c55e' })
    });
    assert.equal(createdSaved.status, 201, 'Create saved player failed');
    savedPlayerId = createdSaved.data.player.id;

    const dupSaved = await api('/players', {
      method: 'POST',
      body: JSON.stringify({ name: savedName.toLowerCase() })
    });
    assert.equal(dupSaved.status, 409, 'Expected 409 for duplicate saved player');

    const listSaved = await api('/players');
    assert.equal(listSaved.status, 200);
    assert.ok(listSaved.data.players.some((p) => p.id === savedPlayerId), 'Saved player missing from list');

    const renamedSavedName = `${savedName}_Ed`;
    const updatedSaved = await api(`/players/${savedPlayerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: renamedSavedName, defaultColor: null })
    });
    assert.equal(updatedSaved.status, 200, 'Update saved player failed');
    assert.equal(updatedSaved.data.player.defaultColor, undefined, 'defaultColor should be cleared');
    console.log('✓ 2. Saved players CRUD & validation passed');

    // 3. Game creation & 1-char validation
    const badGame = await api('/games', {
      method: 'POST',
      body: JSON.stringify({
        name: ' A ',
        superPlayerName: 'Host',
        settings: {
          playerCount: 4,
          maxCardsPerPlayer: 8,
          distributionDirection: 'descending',
          includeWithoutSir: false,
          suitOrder: ['Hearts', 'Diamonds', 'Clubs', 'Spades']
        }
      })
    });
    assert.equal(badGame.status, 400, 'Expected 400 for 1-char game name');

    const createGameRes = await api('/games', {
      method: 'POST',
      body: JSON.stringify({
        name: `Verify Room ${suffix}`,
        superPlayerName: 'HostPlayer',
        settings: {
          playerCount: 4,
          maxCardsPerPlayer: 8,
          distributionDirection: 'descending',
          includeWithoutSir: false,
          suitOrder: ['Hearts', 'Diamonds', 'Clubs', 'Spades']
        }
      })
    });
    assert.equal(createGameRes.status, 201, 'Create game failed');
    const game = createGameRes.data.game;
    console.log('✓ 3. Game creation & validation passed');

    // 4. Add, rename, remove players
    const badAdd = await api(`/games/${game.code}/add-player`, {
      method: 'POST',
      body: JSON.stringify({ playerName: ' B ' })
    });
    assert.equal(badAdd.status, 400, 'Expected 400 for 1-char add-player');

    const addP2 = await api(`/games/${game.code}/add-player`, {
      method: 'POST',
      body: JSON.stringify({ playerName: renamedSavedName })
    });
    assert.equal(addP2.status, 200);

    const addP3 = await api(`/games/${game.code}/add-player`, {
      method: 'POST',
      body: JSON.stringify({ playerName: 'WrongPlayer' })
    });
    assert.equal(addP3.status, 200);
    const wrongPlayer = addP3.data.game.players.find((p) => p.name === 'WrongPlayer');
    assert.ok(wrongPlayer, 'WrongPlayer should exist');

    const removeP3 = await api(`/games/${game.code}/players/${wrongPlayer.id}`, { method: 'DELETE' });
    assert.equal(removeP3.status, 200, 'Remove player failed');
    assert.equal(removeP3.data.game.players.length, 2, 'Expected 2 players after removal');

    const superPlayer = removeP3.data.game.players.find((p) => p.isSuperPlayer);
    const removeSuper = await api(`/games/${game.code}/players/${superPlayer.id}`, { method: 'DELETE' });
    assert.equal(removeSuper.status, 400, 'Expected 400 when removing super player');

    const badRename = await api(`/games/${game.code}/rename-player`, {
      method: 'PATCH',
      body: JSON.stringify({ playerId: superPlayer.id, newName: ' X ' })
    });
    assert.equal(badRename.status, 400, 'Expected 400 for 1-char rename');
    console.log('✓ 4. Add, rename, and remove players passed');

    // 5. Socket.IO live bids (#) & game:update
    const s1 = await connectSocket();
    const s2 = await connectSocket();
    try {
      s1.emit('game:join', game.code);
      s2.emit('game:join', game.code);
      await new Promise((r) => setTimeout(r, 250));

      const p2 = removeP3.data.game.players.find((p) => !p.isSuperPlayer);

      const liveBidPromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for bid:live')), 4000);
        s2.once('bid:live', (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });

      s1.emit('bid:live', { gameCode: game.code, cardRound: 1, playerId: p2.id, bidValue: 5 });
      const receivedLive = await liveBidPromise;
      assert.equal(receivedLive.bidValue, 5, 'Live bid value mismatch');

      const gameUpdatePromise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for game:update')), 4000);
        s2.once('game:update', (payload) => {
          clearTimeout(timer);
          resolve(payload);
        });
      });

      // 6. Concurrent bid updates
      const [bid1Res, bid2Res] = await Promise.all([
        api(`/games/${game.code}/bids`, {
          method: 'PATCH',
          body: JSON.stringify({ round: 1, playerId: superPlayer.id, bid: 3, completed: true })
        }),
        api(`/games/${game.code}/bids`, {
          method: 'PATCH',
          body: JSON.stringify({ round: 1, playerId: p2.id, bid: 2, completed: false })
        })
      ]);
      assert.equal(bid1Res.status, 200);
      assert.equal(bid2Res.status, 200);

      await gameUpdatePromise;

      const freshGame = await api(`/games/${game.code}`);
      const r1 = freshGame.data.game.bids['1'] ?? {};
      assert.equal(r1[superPlayer.id]?.bid, 3, 'Super player bid missing after concurrent write');
      assert.equal(r1[p2.id]?.bid, 2, 'Player 2 bid missing after concurrent write');
      console.log('✓ 5. Socket.IO live bids (#), game:update, and concurrent bids passed');
    } finally {
      s1.disconnect();
      s2.disconnect();
    }

    // 7. Extend distribution & end game
    const initialRows = game.distribution.length;
    const extendRes = await api(`/games/${game.code}/distribution/extend`, {
      method: 'POST',
      body: JSON.stringify({ rowsToAdd: 5 })
    });
    assert.equal(extendRes.status, 200);
    assert.equal(extendRes.data.game.distribution.length, initialRows + 5);

    const endRes = await api(`/games/${game.code}/end-game`, { method: 'POST' });
    assert.equal(endRes.status, 200);
    assert.equal(endRes.data.game.status, 'finished');
    console.log('✓ 6. Extend distribution & end game passed');

    console.log('\nALL_SCENARIOS_PASSED');
  } finally {
    if (savedPlayerId) {
      await api(`/players/${savedPlayerId}`, { method: 'DELETE' }).catch(() => { });
    }
  }
}

run().catch((err) => {
  console.error('VERIFICATION_FAILED:', err);
  process.exit(1);
});
