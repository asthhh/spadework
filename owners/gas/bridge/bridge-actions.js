// Town Gas: the checks this owner offers to other agent sites. All of them live in owners/kit/bridge.js.
import { share } from '../../kit/bridge.js';
export const registerActions = actions => share(actions, 'gas', new URL('../', import.meta.url));
