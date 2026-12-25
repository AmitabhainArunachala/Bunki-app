/** The whole app's front door: what a page needs to run it, and nothing more. A part is reached through its own index. */
export type * from './core/types';
export type * from './host/types';
export { idbRows } from './record/index';
export { startApp, type App, type AppOptions } from './shell/app';
export { standIns, type Ports, type StandIns } from './parts/index';
export { type Shell } from './shell/shell';
export { sharedEngine, type SharedEngine } from './study/index';
