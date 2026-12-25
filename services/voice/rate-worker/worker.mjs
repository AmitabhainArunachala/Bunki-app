import { WorkerEntrypoint } from 'cloudflare:workers';
import { voiceRateEntrypoint } from './limit.mjs';

export default voiceRateEntrypoint(WorkerEntrypoint);
