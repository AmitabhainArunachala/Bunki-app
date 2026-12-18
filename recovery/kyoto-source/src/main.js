import { Pane } from 'tweakpane';
import { mountKyoto } from './kyoto-engine.js';

export { mountKyoto };

const host = document.getElementById('sky-app');
if (host) {
  mountKyoto(host, { standalone: true, Pane });
}
