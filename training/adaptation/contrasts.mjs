import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {rng} from '../../dist/engine.js';
import {mean} from './portfolio.mjs';

function load(file) {
  return JSON.parse(gunzipSync(readFileSync(new URL(`results/${file}.json.gz`, import.meta.url))));
}

// Every cell is fixed, with independent seed bands. Resample whole matched
// sessions within each cell and weight the cells equally.
function contrast(cells) {
  const random = rng(195817);
  const draws = Array.from({length: 4000}, () =>
    mean(cells.map(cell => mean(cell.map(() => cell[Math.floor(random() * cell.length)]))))).sort((a, b) => a - b);
  const leaveOneCellOut = cells.map((_, k) => mean(cells.filter((_, i) => i !== k).map(mean)));
  return {difference: mean(cells.map(mean)), paired95: [draws[100], draws[3899]],
    leaveOneCellOut: [Math.min(...leaveOneCellOut), Math.max(...leaveOneCellOut)]};
}

function fieldArm(row, method) {
  return row.wins[method < 4 ? method : row.selected[method - 4]];
}

function fieldContrast(game, a, b) {
  return contrast(Object.values(game.families).map(family =>
    family.rows.map(sessions =>
      mean(sessions.flatMap(session => session.map(row => fieldArm(row, a) - fieldArm(row, b)))))));
}

function generatedContrast(data, a, b) {
  const left = data.methods.indexOf(a), right = data.methods.indexOf(b);
  return contrast(Object.values(data.holdout).flatMap(family =>
    Object.values(family.modes).map(cell =>
      cell.sessions.map(session => session[left].reward - session[right].reward))));
}

const {games} = load('field');
const generated = load('generated');
const followup = load('followup');

console.log(JSON.stringify({
  coup: {
    ucbVersusAnchor: fieldContrast(games.coup, 4, 0),
    ucbVersusTruthful: fieldContrast(games.coup, 4, 2),
  },
  dice: {
    conservativeVersusAnchor: fieldContrast(games.dice, 6, 0),
  },
  generated: {
    bayesVersusFrozen: generatedContrast(generated, 'bayes', 'frozen'),
    tunedVersusBayes: generatedContrast(generated, 'meta-tuned', 'bayes'),
  },
  followup: {
    bayesVersusFrozen: generatedContrast(followup, 'bayes', 'frozen'),
    hazardVersusBayes: generatedContrast(followup, 'hazard', 'bayes'),
    revealOnlyVersusHazard: generatedContrast(followup, 'hazard-reveal-only', 'hazard'),
  },
}, null, 2));
