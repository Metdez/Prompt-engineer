// Prompt Engine strip: accounts and the auth client are gone. Kept callers use these two.
// Delete this file when its last importer is gone.
export async function signOut(): Promise<void> {}

export async function withSessionRefresh<T>(operation: () => Promise<T>): Promise<T> {
  return operation();
}
