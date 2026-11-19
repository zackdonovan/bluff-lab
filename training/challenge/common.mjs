import {readFileSync} from 'node:fs';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
import {opponent} from '../coup-opponents.mjs';
import {cycleSafeAction} from '../../dist/coup-robust.mjs';
export const base=JSON.parse(readFileSync('dist/coup-neural-policy.json'));
const styles={pressure:JSON.parse(readFileSync('dist/coup-trained-pressure.json')),careful:JSON.parse(readFileSync('dist/coup-trained-careful.json'))};
export function opposing(o,kind,r){return styles[kind]?neuralCoupAction(o,styles[kind]):cycleSafeAction(o,opponent(o,kind,r));}
