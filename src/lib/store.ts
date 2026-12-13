import { createLocalStore } from './localStore';
import { createSupabaseStore } from './supabaseStore';
import type { Store } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Cloud when a Supabase project is configured, otherwise this device only. */
export const store: Store = url && key ? createSupabaseStore(url, key) : createLocalStore();
