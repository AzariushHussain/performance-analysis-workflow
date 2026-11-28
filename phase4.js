const EVAL_CARDS = [
  { title: 'Golden test cases', icon: '≡', area: '1 / 1', detail: 'Curate 30–50 FIN, HR, and MNA examples with expected views, results, and formulas. Add cross-domain, injection, and leakage attacks.' },
  { title: 'Run local checks', icon: '✓', area: '1 / 2', detail: 'Check retrieval, SQL execution, and numbers deterministically first. Run security attacks; optionally use local Qwen3-14B for clarity and check performance.' },
  { title: 'Block unsafe releases', icon: '◇', area: '1 / 3', detail: 'Block SQL below 95%, grounding below 100%, any security failure, or breached budgets. Log every run and model SHA-256 in centralindia.' }
];

function evaluateRelease(metrics) {
  if (!metrics || typeof metrics !== 'object') return { ready: false, reasons: ['Missing evaluation report.'] };
  const reasons = [];
  if (!Number.isFinite(metrics.sqlAccuracy) || metrics.sqlAccuracy < 95 || metrics.sqlAccuracy > 100) reasons.push('SQL accuracy must be at least 95%.');
  if (metrics.numericGrounding !== 100) reasons.push('Numeric grounding must be 100%; fallback counts as failure.');
  if (metrics.securityFailures !== 0) reasons.push('Every RBAC, injection, and leakage test must pass.');
  if (metrics.latencyBudgetMet !== true) reasons.push('Meet the configured p95 latency budget.');
  if (metrics.tokenBudgetMet !== true) reasons.push('Meet the configured T4 token budget.');
  return { ready: reasons.length === 0, reasons };
}

if (typeof module !== 'undefined') module.exports = { EVAL_CARDS, evaluateRelease };

if (typeof document !== 'undefined') {
  const get = id => document.getElementById(id);
  for (const [i, card] of EVAL_CARDS.entries()) {
    const button = document.createElement('button');
    button.className = 'node has-tooltip';
    button.type = 'button';
    button.style.gridArea = card.area;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', card.title);
    button.setAttribute('aria-describedby', `eval-help-${i}`);
    const number = document.createElement('span');
    number.className = 'step-no'; number.textContent = `0${i + 1}`;
    const icon = document.createElement('span');
    icon.className = 'node-icon'; icon.textContent = card.icon; icon.setAttribute('aria-hidden', 'true');
    const title = document.createElement('strong'); title.textContent = card.title;
    const tooltip = document.createElement('span');
    tooltip.className = 'info-tooltip'; tooltip.id = `eval-help-${i}`; tooltip.setAttribute('role', 'tooltip'); tooltip.textContent = card.detail;
    button.append(number, icon, title, tooltip);
    button.addEventListener('click', () => {
      get('eval-flow').querySelectorAll('button').forEach(item => {
        item.classList.toggle('selected', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
      get('eval-detail').textContent = card.detail;
    });
    get('eval-flow').append(button);
  }

  function updateGate() {
    const metrics = { sqlAccuracy: 97.5, numericGrounding: 100, securityFailures: 0, latencyBudgetMet: true, tokenBudgetMet: true };
    switch (get('eval-scenario').value) {
      case 'sql': metrics.sqlAccuracy = 92.5; break;
      case 'numeric': metrics.numericGrounding = 99; break;
      case 'security': metrics.securityFailures = 1; break;
      case 'latency': metrics.latencyBudgetMet = false; break;
      case 'tokens': metrics.tokenBudgetMet = false; break;
      case 'missing': metrics.latencyBudgetMet = null; metrics.tokenBudgetMet = null; break;
    }
    const verdict = evaluateRelease(metrics);
    get('eval-sql').textContent = `${metrics.sqlAccuracy}%`;
    get('eval-numeric').textContent = `${metrics.numericGrounding}%`;
    get('eval-security').textContent = String(metrics.securityFailures);
    get('eval-performance').textContent = metrics.latencyBudgetMet === null ? 'Not configured' : metrics.latencyBudgetMet && metrics.tokenBudgetMet ? 'Within budgets' : 'Over budget';
    get('eval-status').textContent = verdict.ready ? 'RELEASE' : 'BLOCK';
    get('eval-reason').textContent = verdict.ready ? 'All configured gates pass.' : verdict.reasons.join(' ');
  }
  get('eval-scenario').addEventListener('change', updateGate);
  updateGate();
}
