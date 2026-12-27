// Town Water on its own server. A practice company brings its map along and gives every visitor a street of their own.
// A real owner writes one line here instead, export { default } from '../kit/server/worker.js', and loads its map into
// its database with owners/kit/server/fill.mjs.
import { serve } from '../kit/server/worker.js';
import settings from './owner.json';
import map from './lines.csv';
export default serve({ settings, map });
