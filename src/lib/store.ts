import { sampleStore } from './sampleStore';
import type { Store } from './types';

/** No live project on the sample copy. */
export const project = null as { url: string; key: string } | null;
export const store: Store = sampleStore;
