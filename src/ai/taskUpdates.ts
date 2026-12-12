// Dexie live queries may miss worker writes in an already open extension tab.
// Only broadcast an invalidation signal. Task data stays in IndexedDB.
const name = "wispora.ai.tasks";
export function notifyTaskUpdate() {
  const channel = new BroadcastChannel(name);
  channel.postMessage(null);
  channel.close();
}
export function subscribeTaskUpdates(refresh: () => void) {
  const channel = new BroadcastChannel(name);
  channel.onmessage = refresh;
  return () => channel.close();
}
