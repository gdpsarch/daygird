import { createFirebaseProvider } from './providers/firebaseProvider';
import { createLocalProvider } from './providers/localProvider';
import { createRestProvider } from './providers/restProvider';
import { createSupabaseProvider } from './providers/supabaseProvider';
import { DbSettings, StorageProviderAdapter } from './types';

export function createStorageProvider(settings: DbSettings): StorageProviderAdapter {
  switch (settings.activeProvider) {
    case 'supabase':
      return createSupabaseProvider(settings.supabase);
    case 'firebase':
      return createFirebaseProvider(settings.firebase);
    case 'rest':
      return createRestProvider(settings.rest);
    case 'local':
    default:
      return createLocalProvider();
  }
}
