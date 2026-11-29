import { createStore } from './store';

/** Bumped after a successful send so the Send tab clears its form. */
export const sendFormResetStore = createStore(0);
