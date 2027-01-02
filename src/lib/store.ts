import { createLocalStore } from './localStore';
import { createSupabaseStore } from './supabaseStore';
import type { Store } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** The Supabase project this build talks to, or null for this device only. */
export const project = null as { url: string; key: string } | null; // trial copy: this device only, never the live database
export const store: Store = project ? createSupabaseStore(project.url, project.key) : createLocalStore();
