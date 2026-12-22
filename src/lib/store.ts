import { createSupabaseStore } from './supabaseStore';
import type { Store } from './types';

// A sample of the sign-in form for a preview only, with no real project behind it. Not for merging.
export const store: Store = createSupabaseStore('https://sample.supabase.co.invalid', 'sample');
