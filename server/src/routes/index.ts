import { Router } from 'express';
import gamesRouter from './games.js';
import playersRouter from './players.js';

const router = Router();

router.get('/health', (_request, response) => {
  response.json({ ok: true });
});

router.use('/games', gamesRouter);
router.use('/players', playersRouter);

export default router;
