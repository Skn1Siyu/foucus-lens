import {readFileSync, writeFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import initSql from 'sql.js';
import {unpack} from '../core/web-package.mjs';
import {ReviewStore} from '../core/store.mjs';
import {SqlAdapter} from '../core/sql-adapter.mjs';

const reference = process.env.REFERENCE_PACKAGE;
if (!reference) throw new Error('Set REFERENCE_PACKAGE to a desktop .dlreview export of the same demo.');
const SQL = await initSql();
async function open(path, label) {
  try {
    const bytes = await unpack(readFileSync(path));
    return new ReviewStore(new SqlAdapter(new SQL.Database(bytes)));
  } catch {
    throw new Error(`Cannot read the ${label} project. Check the file and export format.`);
  }
}

// A raw assertion diff could contain player IDs, chat or other private replay data.
function compare(actual, expected, field) {
  if (!isDeepStrictEqual(actual, expected)) throw new Error(`Parser mismatch in ${field}`);
}

const web = await open('reports/browser-roundtrip.dlreview', 'browser');
let desktop;
try {
  desktop = await open(reference, 'desktop');
  const meta = web.get('metadata'), ref = desktop.get('metadata');
  for (const key of ['matchId', 'frames', 'events', 'decodeErrors', 'build', 'duration', 'positionCoverage']) {
    compare(meta[key], ref[key], key);
  }
  compare(web.players(), desktop.players(), 'players');
  compare(web.events(), desktop.events(), 'events');
  const samples = [0, 172, 200, 231, 599.9375, 1200, meta.duration - 1];
  for (const [index, time] of samples.entries()) {
    compare(web.frame(time), desktop.frame(time), `frame sample ${index + 1}`);
    compare(web.entities(time), desktop.entities(time), `entity sample ${index + 1}`);
  }
  const report = {
    build: meta.build, decodeErrors: meta.decodeErrors, frames: meta.frames, events: meta.events,
    players: web.players().length, parseSeconds: meta.parseSeconds, metadata: 'matched',
    allPlayers: 'matched', allEvents: 'matched', framesAndEntitiesAt: samples, result: 'passed',
  };
  writeFileSync('reports/parser-parity.json', JSON.stringify(report, null, 2));
  console.log('Browser and desktop parser results match.');
} finally {
  desktop?.close();
  web.close();
}
