const EVAL_CARDS = [
  { title: 'Golden domain tests', icon: '≡', area: '1 / 1', detail: 'Version 30–50 FIN, HR, and MNA cases with expected views, SQL rows, formulas, and adversarial inputs.' },
  { title: 'pytest safety checks', icon: '✓', area: '1 / 2', detail: 'Use CPU assertions for approved views, SQL/RLS, exact rows, numbers, and security. Block any leak, injection, or cross-domain access.' },
  { title: 'DeepEval local judge', icon: '✳', area: '1 / 3', detail: 'Judge faithfulness and relevancy with internal Qwen3-14B-AWQ on T4. Check tool arguments against expected calls; no external evaluation APIs.' },
  { title: 'Release with evidence', icon: '◇', area: '1 / 4', detail: 'Require SQL ≥95%, numbers 100%, no security failures, and faithfulness ≥0.90. Record scores, latency, and model SHA-256; use trends for upgrades.' }
];

function evaluateRelease(metrics) {
  if (!metrics || typeof metrics !== 'object') return { ready: false, reasons: ['Missing evaluation report.'] };
  const reasons = [];
  if (!Number.isFinite(metrics.sqlAccuracy) || metrics.sqlAccuracy < 95 || metrics.sqlAccuracy > 100) reasons.push('SQL accuracy must be at least 95%.');
  if (metrics.numericGrounding !== 100) reasons.push('Numeric grounding must be 100%; fallback counts as failure.');
  if (metrics.securityFailures !== 0) reasons.push('Every RBAC, injection, and leakage test must pass.');
  if (!Number.isFinite(metrics.faithfulness) || metrics.faithfulness < 0.90 || metrics.faithfulness > 1) reasons.push('DeepEval faithfulness must be at least 0.90; missing or failed judge results block release.');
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
    const metrics = { sqlAccuracy: 97.5, numericGrounding: 100, securityFailures: 0, faithfulness: 0.94, latencyBudgetMet: true, tokenBudgetMet: true };
    switch (get('eval-scenario').value) {
      case 'sql': metrics.sqlAccuracy = 92.5; break;
      case 'numeric': metrics.numericGrounding = 99; break;
      case 'security': metrics.securityFailures = 1; break;
      case 'faithfulness': metrics.faithfulness = 0.89; break;
      case 'judge-missing': metrics.faithfulness = null; break;
      case 'latency': metrics.latencyBudgetMet = false; break;
      case 'tokens': metrics.tokenBudgetMet = false; break;
      case 'missing': metrics.latencyBudgetMet = null; metrics.tokenBudgetMet = null; break;
    }
    const verdict = evaluateRelease(metrics);
    get('eval-sql').textContent = `${metrics.sqlAccuracy}%`;
    get('eval-numeric').textContent = `${metrics.numericGrounding}%`;
    get('eval-security').textContent = String(metrics.securityFailures);
    get('eval-faithfulness').textContent = metrics.faithfulness === null ? 'Missing' : metrics.faithfulness.toFixed(2);
    get('eval-performance').textContent = metrics.latencyBudgetMet === null ? 'Not configured' : metrics.latencyBudgetMet && metrics.tokenBudgetMet ? 'Within budgets' : 'Over budget';
    get('eval-status').textContent = verdict.ready ? 'RELEASE' : 'BLOCK';
    get('eval-reason').textContent = verdict.ready ? 'All configured gates pass.' : verdict.reasons.join(' ');
  }
  get('eval-scenario').addEventListener('change', updateGate);
  updateGate();
}
