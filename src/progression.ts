const entries = {
  cafeAccepted: { label: 'Adelanto de Café Connect', credits: 300, skills: [] },
  database: { label: 'Database para Café Connect', credits: -200, skills: [] },
  auth: { label: 'Auth para Café Connect', credits: -100, skills: [] },
  cafe: { label: 'Entrega de Café Connect', credits: 900, skills: ['DB', 'AU', 'SC'] },
  library: { label: 'Entrega de Digital Library', credits: 1100, skills: ['DB', 'ST', 'SC'] },
  market: { label: 'Entrega de Market Hub', credits: 1450, skills: ['AU', 'EF', 'SC'] },
  logistics: { label: 'Entrega de Live Logistics', credits: 1800, skills: ['DB', 'RT', 'SC'] },
  enterprise: { label: 'Entrega de Enterprise Cloud', credits: 2300, skills: ['AU', 'DB', 'EF', 'SC'] },
} as const;

type Entry = keyof typeof entries;
const storageKey = 'supaspire.progress.v1';
const badges = [
  { key: 'cafe', label: 'First Build · Primer contrato entregado' },
  { key: 'library', label: 'Data Guardian · Archivos privados por propietario' },
  { key: 'logistics', label: 'Debugger · Suscripción y reconexión verificadas' },
  { key: 'enterprise', label: 'Solutions Architect · Campaña completada' },
] as const;

export function mountProgression(root: HTMLElement, balance: HTMLElement) {
  const history = new Set<Entry>();
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(stored)) {
      for (const key of stored) {
        if (typeof key === 'string' && Object.hasOwn(entries, key)) history.add(key as Entry);
      }
    }
  } catch { /* The campaign still runs without local storage. */ }

  const formatter = new Intl.NumberFormat('es-AR');
  const format = (amount: number) => formatter.format(amount) + ' CR';
  const skills = ['DB', 'AU', 'SC', 'ST', 'EF', 'RT'] as const;
  root.innerHTML = `
    <details class="progress-log">
      <summary>Bitácora del estudio</summary>
      <p id="studio-reputation"></p>
      <dl id="studio-skills"></dl>
      <ul id="studio-badges" aria-label="Insignias" hidden></ul>
      <ol id="studio-ledger"></ol>
    </details>`;
  const reputation = root.querySelector<HTMLElement>('#studio-reputation')!;
  const skillList = root.querySelector<HTMLElement>('#studio-skills')!;
  const ledger = root.querySelector<HTMLElement>('#studio-ledger')!;
  const earnedBadges = root.querySelector<HTMLElement>('#studio-badges')!;

  function render() {
    const earned = [...history].map((key) => entries[key]);
    balance.textContent = format(earned.reduce((sum, event) => sum + event.credits, 2500));
    const completed = (['cafe', 'library', 'market', 'logistics', 'enterprise'] as const).filter((key) => history.has(key)).length;
    reputation.textContent = completed === 0 ? 'En formación · Sin entregas' :
      `Reputación ${completed} · ${completed}/5 contratos entregados`;
    skillList.replaceChildren(...skills.flatMap((skill) => {
      const term = document.createElement('dt');
      const score = document.createElement('dd');
      term.textContent = skill;
      score.textContent = String(earned.reduce((points, entry) => points + (entry.skills.some((value) => value === skill) ? 1 : 0), 0));
      return [term, score];
    }));
    ledger.replaceChildren(...earned.slice().reverse().map((event) => {
      const item = document.createElement('li');
      item.textContent = `${event.label} · ${event.credits > 0 ? '+' : '−'}${format(Math.abs(event.credits))}`;
      return item;
    }));
    earnedBadges.replaceChildren(...badges.filter(({ key }) => history.has(key)).map(({ label }) => {
      const entry = document.createElement('li');
      entry.textContent = label;
      return entry;
    }));
    earnedBadges.hidden = earnedBadges.childElementCount === 0;
  }

  function record(...keys: Entry[]) {
    const before = history.size;
    for (const key of keys) history.add(key);
    if (history.size === before) return;
    try { localStorage.setItem(storageKey, JSON.stringify([...history])); } catch { /* Optional storage. */ }
    render();
  }

  render();
  return { record, has: (key: Entry) => history.has(key) };
}
