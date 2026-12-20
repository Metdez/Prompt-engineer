// Prompt Engine strip: accounts are gone. Every caller sees a loaded, signed-out state.
// Delete this file when its last importer is gone.
const SIGNED_OUT = {
  isSignedIn: false,
  isGracePeriodOnly: false,
  isLoaded: true,
  session: null,
  user: null,
  isOfflineAccount: false,
  refetch: async () => null,
};

export function useAuth() {
  return SIGNED_OUT;
}
