// Town Gas's own page: the same checks its bridge offers to other sites.
import { share } from '../kit/bridge.js';
export const registerActions = actions => share(actions, 'gas', new URL('./', import.meta.url), true);
