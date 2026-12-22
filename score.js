// This first exercise models a single over. Wides and no-balls cost one each.
export function applyBall(state, event) {
  const extra = event === 'Wd' || event === 'Nb';
  const wicket = event === 'W';
  if (!extra && !wicket && ![0, 1, 2, 3, 4, 6].includes(event)) {
    throw new Error('Unknown delivery');
  }
  const runs = state.runs + (extra ? 1 : wicket ? 0 : event);
  const legal = state.legal + (extra ? 0 : 1);
  return {
    runs, legal, wickets: state.wickets + Number(wicket),
    overs: Math.floor(legal / 6) + '.' + (legal % 6),
    runRate: legal ? (6 * runs / legal).toFixed(2) : '—'
  };
}
