const QUERY_STAGES = {
  auth: { title: 'Private access', icon: '→', area: '1 / 1', detail: 'Internal APIM validates Entra ID and FIN/HR/MNA access. Prompts and role-specific cache_salt stay separate; PostgreSQL enforces row-level security.' },
  input: { title: 'Input safety', icon: '◇', area: '1 / 2', detail: 'India-hosted Presidio masks names, PAN/Aadhaar, salaries, and deal codenames. Llama Guard 3 blocks detected prompt injections before Qwen.' },
  context: { title: 'Domain catalog', icon: '≡', area: '1 / 3', detail: '≤60 KPIs/domain (~80 total): cache approved domain formulas in VRAM without embeddings. Otherwise, or for documents, CPU ONNX bge-small-en-v1.5 + pgvector/tsvector return 5–8 cards.' },
  model: { title: 'T4 model hosting', icon: '✳', area: '2 / 3', detail: 'Azure Container Apps Serverless T4 hosts Qwen3-14B INT4/AWQ through vLLM. Native 32K context, no YaRN; idle compute costs $0.' },
  sql: { title: 'SQL safety check', icon: '✓', area: '2 / 2', detail: 'sqlglot permits SELECT-only queries with mandatory row limits and no cross-domain tables. Read-only PostgreSQL roles and row-level security enforce access.' },
  views: { title: 'Approved PostgreSQL views', icon: '▤', area: '2 / 1', detail: 'Read-only PostgreSQL views enforce row-level security and perform standard KPI math first. Sandboxed Python is optional for pivots, sensitivity grids, or statistics.' },
  summary: { title: 'Short text summary', icon: '≡', area: '3 / 1', detail: 'The model writes only a short summary. PostgreSQL rows go directly to the UI without model edits.' },
  verify: { title: 'Summary number check', icon: '✓', area: '3 / 2', detail: 'FastAPI checks every summary number against SQL and scans PII/MNPI. Retry once, then hide failures; untouched SQL tables bypass the model.' },
  answer: { title: 'Verified query response', icon: '↗', area: '3 / 3', detail: 'Show the untouched PostgreSQL table first, then the checked summary. If a retry fails, keep the table and hide the summary.' },
  privacy: { title: 'Mask telemetry first', icon: '◇', area: null, detail: 'Require Presidio masking of HR PII and deal codenames before recording prompts or span content. Drop content if masking fails.' },
  tracing: { title: 'OTel GenAI tracing', icon: '≡', area: null, detail: 'Instrument FastAPI and LangGraph once with OTel GenAI spans. Export masked telemetry directly to Azure Monitor Application Insights in centralindia.' },
  logs: { title: 'Central India logs', icon: '≡', area: null, detail: 'Link Application Insights to Log Analytics, both in centralindia. Keep telemetry in Microsoft Azure, with no external SaaS tracing.' },
  worm: { title: 'Immutable audit archive', icon: '▣', area: null, detail: 'Archive masked audit JSON in retention-locked WORM Blob Storage. Keep the archive in centralindia with disaster recovery inside India.' },
  siem: { title: 'Security alerts', icon: '◇', area: null, detail: 'Microsoft Sentinel in centralindia alerts on AST denials and cross-domain probes. Microsoft Purview governs retention.' },
  phoenix: { title: 'Future trace explorer', icon: '↗', area: null, detail: 'Optional Phoenix container in centralindia uses existing PostgreSQL for deeper LangGraph trace comparisons. Attach through OTel exporter configuration without application reinstrumentation.' }
};
const QUERY_CAPTIONS = {
  auth: 'Entra ID · private gateway', input: 'Input · PII/MNPI + injection', context: 'Domain formulas · cached',
  model: 'Qwen3-14B · INT4/AWQ', sql: 'SQL · read-only + domain rules', views: 'SQL first · Python optional',
  summary: 'Qwen writes prose only', verify: 'Output · FastAPI CPU only', answer: 'SQL table + checked summary',
  privacy: 'Presidio · before capture', tracing: 'FastAPI + LangGraph · OTel', logs: 'Application Insights + Log Analytics',
  worm: 'WORM JSON · India DR', siem: 'Sentinel · centralindia', phoenix: 'Future only · off by default'
};
const QUERY_ORDER = ['auth', 'input', 'context', 'model', 'sql', 'views', 'summary', 'verify', 'answer'];
const QUERY_PAIRS = [...QUERY_ORDER.slice(1).map((to, i) => [QUERY_ORDER[i], to]), ['views', 'answer'], ['verify', 'summary'], ['input', 'privacy'], ['sql', 'privacy'], ['verify', 'privacy'], ['privacy', 'tracing'], ['tracing', 'logs'], ['logs', 'worm'], ['logs', 'siem'], ['tracing', 'phoenix']];

const VERIFIER_ROWS = [
  { unit: 'Consumer', revenue_cr: 42, margin_pct: 68.4 },
  { unit: 'Enterprise', revenue_cr: 18.5, margin_pct: 61.2 }
];
const ALLOWED_NUMBERS = [
  ...VERIFIER_ROWS.flatMap(row => [{ value: row.margin_pct, tolerance: 0.05 }, { value: row.revenue_cr, tolerance: 0.05 }]),
  { value: VERIFIER_ROWS.reduce((sum, row) => sum + row.revenue_cr, 0), tolerance: 0.05 },
  { value: Math.max(...VERIFIER_ROWS.map(row => row.margin_pct)) - Math.min(...VERIFIER_ROWS.map(row => row.margin_pct)), tolerance: 0.05 },
  { value: VERIFIER_ROWS.length, tolerance: 0 }, { value: 2026, tolerance: 0 }
];
const GROUNDED_SUMMARY = 'For 2026, revenue totals ₹60.5 Cr across 2 units. Consumer margin is 68.4% versus 61.2%, a 7.2 pp gap.';
const BAD_SUMMARY = 'For 2026, revenue totals ₹60.5 Cr. Consumer margin is 62.1%, up 9.5% QoQ.';
const BAD_RETRY = 'Revenue totals ₹60.5 Cr, with a 62.1% margin.';

function inspectExampleSummary(text) {
  // shortcut: fixed-fixture numeric membership only; production needs typed claim provenance and policy checks.
  const numbers = [...text.matchAll(/[-+−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g)].map(match => {
    const value = Number(match[0].replaceAll(',', '').replace('−', '-'));
    return { text: match[0], index: match.index, value, allowed: ALLOWED_NUMBERS.some(item => Math.abs(item.value - value) <= item.tolerance + 1e-9) };
  });
  return { text, numbers, unsupported: numbers.filter(number => !number.allowed).map(number => number.value) };
}

function verificationExample(scenario) {
  if (!['verified', 'retry', 'output-blocked'].includes(scenario)) throw new RangeError('Unknown verifier example');
  const first = inspectExampleSummary(scenario === 'verified' ? GROUNDED_SUMMARY : BAD_SUMMARY);
  const retry = scenario === 'verified' ? null : inspectExampleSummary(scenario === 'retry' ? GROUNDED_SUMMARY : BAD_RETRY);
  const last = retry || first;
  const passed = last.unsupported.length === 0;
  return { first, retry, verified_table: VERIFIER_ROWS, narrative_summary: passed ? last.text : null, numeric_grounding_verified: passed, attempts: retry ? 2 : 1 };
}

function queryPath(scenario, domain, hybrid) {
  if (!['FIN', 'HR', 'MNA'].includes(domain) || typeof hybrid !== 'boolean') throw new RangeError('Invalid query context');
  const cases = {
    verified: { stop: 'answer', status: 'VERIFIED', detail: 'Grounded answer returned.' },
    retry: { stop: 'answer', status: 'RETRY PASSED', detail: 'Unsupported numbers caught; one rewrite passes. SQL table unchanged.' },
    'input-blocked': { stop: 'input', status: 'INPUT BLOCKED', detail: 'Injection attempt stopped before context or T4 access.' },
    'sql-blocked': { stop: 'sql', status: 'SQL BLOCKED', detail: 'Repeated SQL / domain denial; no database execution. Sentinel rule alert.' },
    'output-blocked': { stop: 'answer', status: 'TABLE ONLY', detail: 'Second summary failure: prose withheld; verified SQL table delivered.' }
  };
  if (!Object.hasOwn(cases, scenario)) throw new RangeError('Unknown query path');
  const state = cases[scenario];
  const nodes = QUERY_ORDER.slice(0, QUERY_ORDER.indexOf(state.stop) + 1);
  nodes.push('privacy', 'tracing', 'logs', 'worm', 'siem');
  const edges = QUERY_PAIRS.filter(([from, to]) => {
    if (!nodes.includes(from) || !nodes.includes(to)) return false;
    if (from === 'verify' && to === 'summary') return ['retry', 'output-blocked'].includes(scenario);
    if (from === 'verify' && to === 'answer') return scenario !== 'output-blocked';
    return true;
  }).map(pair => pair.join('-'));
  return { nodes, edges, status: state.status, domain, mode: hybrid ? 'hybrid_top_5_8' : 'prefix_cache_under_80', detail: state.detail };
}

if (typeof module !== 'undefined') module.exports = { queryPath, inspectExampleSummary, verificationExample };

if (typeof document !== 'undefined') {
  const get = id => document.getElementById(id);
  const diagram = get('query-diagram');
  const svg = get('query-links');
  const buttons = {};
  for (const [id, stage] of Object.entries(QUERY_STAGES)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'node has-tooltip query-node';
    button.id = `q-${id}`;
    button.dataset.stage = id;
    if (id === 'phoenix') button.classList.add('optional-node');
    button.setAttribute('aria-label', stage.title);
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-describedby', `q-help-${id}`);
    if (stage.area) {
      button.style.gridArea = stage.area;
      button.dataset.row = stage.area.split(' / ')[0];
      button.dataset.column = stage.area.split(' / ')[1];
    }
    const number = document.createElement('span');
    number.className = 'step-no';
    number.textContent = stage.area ? String(QUERY_ORDER.indexOf(id) + 1).padStart(2, '0') : id === 'phoenix' ? 'FUTURE' : 'AUDIT';
    const icon = document.createElement('span');
    icon.className = 'node-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = stage.icon;
    const title = document.createElement('strong');
    title.textContent = stage.title;
    const caption = document.createElement('span');
    caption.className = 'node-caption';
    caption.textContent = QUERY_CAPTIONS[id];
    const tooltip = document.createElement('span');
    tooltip.className = 'info-tooltip';
    tooltip.id = `q-help-${id}`;
    tooltip.setAttribute('role', 'tooltip');
    tooltip.textContent = stage.detail;
    button.append(number, icon, title, caption, tooltip);
    button.addEventListener('click', () => {
      for (const item of Object.values(buttons)) {
        item.classList.toggle('selected', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      }
      get('query-detail').textContent = stage.detail;
    });
    get(stage.area ? 'query-grid' : 'audit-grid').append(button);
    buttons[id] = button;
  }
  const paths = QUERY_PAIRS.map(([from, to]) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('marker-end', 'url(#query-arrow)');
    path.dataset.edge = `${from}-${to}`;
    if (to === 'privacy' || to === 'phoenix' || from === 'verify' && to === 'summary') path.classList.add('branch-link');
    svg.append(path);
    return { from, to, path };
  });
  const tableLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  tableLabel.classList.add('table-route-label');
  tableLabel.textContent = 'Untouched SQL table only';
  svg.append(tableLabel);

  function drawLinks() {
    const bounds = diagram.getBoundingClientRect();
    const vertical = window.matchMedia('(max-width: 600px)').matches;
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    const box = id => {
      const r = buttons[id].getBoundingClientRect();
      return { l: r.left - bounds.left, r: r.right - bounds.left, t: r.top - bounds.top, b: r.bottom - bounds.top, x: (r.left + r.right) / 2 - bounds.left, y: (r.top + r.bottom) / 2 - bounds.top };
    };
    for (const { from, to, path } of paths) {
      const a = box(from), b = box(to);
      let d;
      if (from === 'views' && to === 'answer') {
        const bridge = a.b + 12;
        const tableStart = a.l + (a.r - a.l) * 0.8;
        const tableEnd = b.l + (b.r - b.l) * 0.8;
        d = vertical ? `M ${a.r} ${a.y} H ${bounds.width - 4} V ${b.y} H ${b.r + 3}` : `M ${tableStart} ${a.b} V ${bridge} H ${tableEnd} V ${b.t - 3}`;
        tableLabel.style.display = vertical ? 'none' : '';
        tableLabel.setAttribute('x', (tableStart + tableEnd) / 2);
        tableLabel.setAttribute('y', bridge - 5);
      } else if (from === 'verify' && to === 'summary') {
        d = vertical ? `M ${a.r} ${a.y} H ${bounds.width - 12} V ${b.y} H ${b.r + 3}` : `M ${a.x} ${a.t} V ${Math.min(a.t, b.t) - 16} H ${b.x} V ${b.t - 3}`;
      } else if (to === 'privacy') {
        if (vertical) d = `M ${a.l} ${a.y} H 4 V ${b.y} H ${b.l - 3}`;
        else {
          const gap = (box('sql').r + box('model').l) / 2;
          d = `M ${a.r} ${a.y} H ${gap} V ${b.t - 16} H ${b.x} V ${b.t - 3}`;
        }
      } else if (from === 'logs' && to === 'siem' || to === 'phoenix') {
        const bridge = a.b + (to === 'phoenix' ? 12 : 24);
        d = vertical ? `M ${a.r} ${a.y} H ${bounds.width - (to === 'phoenix' ? 12 : 4)} V ${b.y} H ${b.r + 3}` : `M ${a.x} ${a.b} V ${bridge} H ${b.x} V ${b.t - 3}`;
      } else if (vertical || Math.abs(a.x - b.x) < 2) d = `M ${a.x} ${a.b} V ${b.t - 3}`;
      else d = a.x < b.x ? `M ${a.r} ${a.y} H ${b.l - 3}` : `M ${a.l} ${a.y} H ${b.r + 3}`;
      path.setAttribute('d', d);
    }
  }

  function renderProse(id, inspected) {
    const parts = [];
    let position = 0;
    for (const number of inspected.numbers) {
      parts.push(document.createTextNode(inspected.text.slice(position, number.index)));
      const mark = document.createElement('mark');
      mark.className = number.allowed ? 'numeric-token' : 'numeric-token invalid-number';
      mark.textContent = number.text;
      mark.setAttribute('aria-label', `${number.text}: ${number.allowed ? 'grounded' : 'unsupported'}`);
      parts.push(mark);
      position = number.index + number.text.length;
    }
    parts.push(document.createTextNode(inspected.text.slice(position)));
    get(id).replaceChildren(...parts);
  }

  function updateVerifier(scenario) {
    const available = ['verified', 'retry', 'output-blocked'].includes(scenario);
    get('verifier-lab').hidden = !available;
    if (!available) return;
    const example = verificationExample(scenario);
    renderProse('summary-draft', example.first);
    get('draft-label').textContent = example.retry ? 'Rejected draft · unsupported numbers highlighted' : 'Qwen summary · delivered';
    get('summary-retry').hidden = !example.retry;
    if (example.retry) {
      renderProse('summary-rewrite', example.retry);
      get('retry-feedback').textContent = `Retry once: ${example.first.unsupported.join(', ')} are not supported by SQL. Rewrite using only returned values.`;
      get('retry-label').textContent = example.numeric_grounding_verified ? 'Single retry · delivered' : 'Single retry · rejected';
    }
    get('withheld-banner').hidden = example.numeric_grounding_verified;
    const last = example.retry || example.first;
    get('number-match-count').textContent = `${last.numbers.length - last.unsupported.length}/${last.numbers.length} numbers match`;
    get('verifier-result').textContent = example.numeric_grounding_verified ? `PASS · ${example.attempts === 1 ? 'No retry needed' : 'One retry used'} · table + summary delivered.` : `FAIL CLOSED · ${last.unsupported.join(', ')} still unsupported · SQL table only.`;
    get('verifier-audit').textContent = JSON.stringify({ example_only: true, workspace_region: 'centralindia', application_insights_region: 'centralindia', telemetry_order: ['presidio_mask', 'otel_genai_capture', 'azure_monitor_export'], raw_prompt_recorded: false, privacy_policy: 'drop_content_if_masking_fails', verifier_location: 'fastapi_orchestrator', numeric_grounding_verified: example.numeric_grounding_verified, attempts: example.attempts, unsupported_numbers: last.unsupported, response_fields: example.numeric_grounding_verified ? ['verified_table', 'narrative_summary'] : ['verified_table'] }, null, 2);
  }

  function updatePath() {
    const hybrid = get('query-retrieval').checked;
    const route = queryPath(get('query-scenario').value, get('query-domain').value, hybrid);
    for (const [id, button] of Object.entries(buttons)) button.classList.toggle('on-path', route.nodes.includes(id));
    paths.forEach(({ path }) => path.classList.toggle('on-path', route.edges.includes(path.dataset.edge)));
    buttons.context.querySelector('.node-caption').textContent = `${route.domain} · ${hybrid ? 'Top 5–8 KPI cards' : 'Domain formulas · cached'}`;
    buttons.model.querySelector('.node-caption').textContent = `Qwen3-14B · ${route.domain} cache only`;
    get('query-status').textContent = route.status;
    get('query-summary').textContent = `${route.domain} · ${hybrid ? 'hybrid retrieval' : 'cached domain formulas'} · ${route.detail}`;
    diagram.dataset.scenario = get('query-scenario').value;
    buttons.answer.querySelector('.node-caption').textContent = get('query-scenario').value === 'output-blocked' ? 'SQL table only · summary withheld' : QUERY_CAPTIONS.answer;
    updateVerifier(get('query-scenario').value);
    drawLinks();
  }
  ['query-domain', 'query-scenario', 'query-retrieval'].forEach(id => get(id).addEventListener('change', updatePath));
  new ResizeObserver(drawLinks).observe(diagram);
  updatePath();
}
