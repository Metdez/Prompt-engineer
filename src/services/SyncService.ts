// Prompt Engine strip: cloud sync is gone. Kept callers (notes, dictionary, skills) still call
// these; every call does nothing. Delete this file when its last importer is gone.
export type DictionarySyncResult = "synced" | "skipped" | "failed";

export class SyncService {
  canSync(): boolean {
    return false;
  }
  async purgeTeamSpacesForSignOut(_expectedGeneration?: number): Promise<void> {}
  async verifyTeamSpacesForAccount(_authGeneration: number): Promise<number> {
    return 0;
  }
  forgetAccount(_accountId: string): void {}
  startAutoSync(): void {}
  setNoteOpen(_open: boolean): void {}
  requestSyncAll(_reason?: string): void {}
  async syncDictionaryNow(): Promise<DictionarySyncResult> {
    return "skipped";
  }
  async syncSharedDictionaryNow(): Promise<DictionarySyncResult> {
    return "skipped";
  }
  debouncedPush(_entityType: string, _entityId: number): void {}
  async ensureNoteSynced(_localId: number): Promise<string | null> {
    return null;
  }
  async syncAnalyticsNow(): Promise<boolean> {
    return false;
  }
}

export const syncService = new SyncService();

// Cloud team spaces never arrive, so there is nothing to mirror or purge.
export async function upsertCloudSpaces(_cloudSpaces: unknown[]): Promise<number[]> {
  return [];
}
export async function markSpacePurged(_cloudSpaceId: string, _reason: "deleted"): Promise<void> {}
export async function releasePurgedSpace(_cloudSpaceId: string): Promise<void> {}
