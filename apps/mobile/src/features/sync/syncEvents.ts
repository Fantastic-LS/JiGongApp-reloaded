type LocalMutationListener = () => void;

const localMutationListeners = new Set<LocalMutationListener>();

export function subscribeToLocalMutations(
  listener: LocalMutationListener
): () => void {
  localMutationListeners.add(listener);

  return () => {
    localMutationListeners.delete(listener);
  };
}

export function notifyLocalMutation(): void {
  for (const listener of localMutationListeners) {
    listener();
  }
}
