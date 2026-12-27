// What Spadework offers to other agent sites. Drawing and asking stay on the page, where a person can see the yard.
import { SHARED } from '../js/shared-actions.js';
export function registerActions(actions) { for (const a of SHARED) actions.register({ ...a, availability: 'bridge', callerOrigins: ['*'] }); }
