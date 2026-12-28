// Power network, Lyon's own page: the same checks its bridge offers to other sites.
import { share } from '../kit/bridge.js';
export const registerActions = actions => share(actions, 'lyonpower', new URL('./', import.meta.url), true);
