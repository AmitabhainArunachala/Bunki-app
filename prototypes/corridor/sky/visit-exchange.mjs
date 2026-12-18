// The switch is a round trip, not a second browsing history. Keep one
// opaque handle while the other renderer is running. No renderer, event,
// storage key, card, answer, progress or canvas crosses this boundary.
export function visitExchange(level, holdOwner) {
  let parked = null, pending = null;
  let committed = level.state;
  function clear() { parked = pending = null; }
  level.subscribe(state => {
    if (state.preview) return;
    if (state.mode !== committed.mode || state.value !== committed.value) clear();
    committed = state;
  });
  function valid(slot, kind) {
    const { mode, value, preview } = level.state;
    return slot?.kind === kind && !preview && slot.mode === mode && slot.value === value && slot.owns();
  }
  function leave(from, engine, to) {
    const last = parked;
    clear();
    if (!engine?.ok || from === to || level.state.preview) return;
    try {
      const owns = holdOwner();
      if (!owns?.()) return;
      const { mode, value } = level.state;
      if (valid(last, to)) pending = last;
      const ticket = engine.readVisit?.();
      if (ticket && owns()) parked = {kind: from, ticket, mode, value, owns};
    } catch {
      // The sky can still be changed if the departing canvas was lost.
      parked = null;
    }
  }
  // The atlas and fonts can follow the renderer. Stay out of other rooms
  // and never deliver an old handle into a replacement engine.
  function arrive(kind, engine) {
    const visit = pending;
    pending = null;
    if (!engine?.ok) { clear(); return false; }
    try {
      return valid(visit, kind) && engine.restoreVisit?.(visit.ticket) === true;
    } catch { return false; }
  }
  return {leave, arrive, clear};
}
