// Serves the built game, and nothing else in this repo, on Coditas Lab, and runs the race rooms on /ws.
import { startServer } from './server/app.mjs';
import { RACE } from './src/race.js';

const port = Number(process.env.PORT) || 3000;
const { close } = await startServer({ port, finish: RACE.finish, log: console.error });
console.log(`Lost Signal on port ${port}`);

for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
  setTimeout(() => process.exit(0), 3000).unref();
  close().then(() => process.exit(0));
});
