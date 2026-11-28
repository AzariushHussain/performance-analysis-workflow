function reviewPath(outcome, embeddings) {
  const beforeReview = ['upload', 'parse', 'draft', 'gate', 'review'];
  const edges = ['upload-parse', 'parse-draft', 'draft-gate', 'gate-review'];
  switch (outcome) {
    case 'approved':
      return {
        nodes: [...beforeReview, ...(embeddings ? ['embed'] : []), 'registry', 'sync'],
        edges: [...edges, ...(embeddings ? ['review-embed', 'embed-registry'] : ['review-registry']), 'registry-sync'],
        status: 'APPROVED', detail: 'Separate approver → atomic version + view → agent refresh.'
      };
    case 'rejected':
      return { nodes: beforeReview, edges: [...edges, 'review-parse'], status: 'REJECTED', detail: 'Notes return to the CPU worker; revise and review again.' };
    case 'blocked':
      return { nodes: beforeReview, edges, status: 'BLOCKED', detail: 'Uploader = approver. Publication requires a different approver.' };
    case 'pending':
      return { nodes: beforeReview, edges, status: 'PENDING_REVIEW', detail: 'Diff + 5 sample rows await a domain approver.' };
    default: throw new RangeError('Unknown review path');
  }
}

if (typeof module !== 'undefined') module.exports = { reviewPath };

if (typeof document !== 'undefined') {
  const get = id => document.getElementById(id);
  const pipeline = get('pipeline');
  const svg = get('pipeline-links');
  const stages = [...pipeline.querySelectorAll('[data-stage]')];
  const details = {
    upload: 'Entra ID designer uploads an immutable spec to private Blob Storage; Event Grid Namespace pull triggers the worker.',
    parse: 'CPU Container Apps parse locally (openpyxl / DOCX / PyMuPDF), calculate SHA-256, and pass schema + text to the T4.',
    draft: 'Existing Qwen3-14B via vLLM emits strict guided JSON: business formula, SQL SELECT, and optional DataFrame spec.',
    gate: 'sqlglot AST checks SELECT-only SQL and domain isolation; read-only PostgreSQL EXPLAIN + LIMIT 5 runs then rolls back.',
    review: 'Entra ID domain approver reviews the diff and five live sample rows; the uploader cannot approve.',
    registry: 'After four-eyes approval, publish the version and view in governance.kpi_registry atomically. The LLM never writes to production.',
    embed: 'Above 60 KPIs/domain (~80 total), or for document search, optionally use CPU BGE-small ONNX + pgvector/tsvector. Return 5–8 approved domain cards.',
    sync: 'NOTIFY kpi_catalog_changed reloads the domain static prompt or pgvector catalog in the live query agent.'
  };
  const pairs = [
    ['upload', 'parse'], ['parse', 'draft'], ['draft', 'gate'], ['gate', 'review'],
    ['review', 'registry'], ['review', 'parse'], ['review', 'embed'], ['embed', 'registry'], ['registry', 'sync']
  ];
  const paths = pairs.map(([from, to]) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('marker-end', 'url(#arrow)');
    path.dataset.edge = `${from}-${to}`;
    if (from === 'embed' || to === 'embed' || to === 'parse' && from === 'review') path.classList.add('branch-link');
    svg.append(path);
    return { from, to, path };
  });

  function drawLinks() {
    const bounds = pipeline.getBoundingClientRect();
    const vertical = window.matchMedia('(max-width: 600px)').matches;
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    const box = id => {
      const r = get(`p2-${id}`).getBoundingClientRect();
      return { l: r.left - bounds.left, r: r.right - bounds.left, t: r.top - bounds.top, b: r.bottom - bounds.top, x: (r.left + r.right) / 2 - bounds.left, y: (r.top + r.bottom) / 2 - bounds.top };
    };
    for (const { from, to, path } of paths) {
      const a = box(from), b = box(to);
      let d;
      if (vertical) {
        if (from === 'review' && to === 'parse') {
          d = `M ${a.l} ${a.y} H 4 V ${b.y} H ${b.l - 3}`;
        } else if (from === 'review' && to === 'registry') {
          d = `M ${a.r} ${a.y} H ${bounds.width - 4} V ${b.y} H ${b.r + 3}`;
        } else {
          d = `M ${a.x} ${a.b} V ${b.t - 3}`;
        }
      } else if (from === 'embed' && to === 'registry') {
        const midX = (a.l + b.r) / 2;
        d = `M ${a.l} ${a.y} H ${midX} V ${b.y} H ${b.r + 3}`;
      } else if (Math.abs(a.y - b.y) < 2) {
        d = a.x < b.x ? `M ${a.r} ${a.y} H ${b.l - 3}` : `M ${a.l} ${a.y} H ${b.r + 3}`;
      } else {
        d = a.y < b.y ? `M ${a.x} ${a.b} V ${b.t - 3}` : `M ${a.x} ${a.t} V ${b.b + 3}`;
      }
      path.setAttribute('d', d);
    }
  }

  function updatePath() {
    const route = reviewPath(get('outcome').value, get('use-embeddings').checked);
    stages.forEach(button => button.classList.toggle('on-path', route.nodes.includes(button.dataset.stage)));
    paths.forEach(({ path }) => path.classList.toggle('on-path', route.edges.includes(path.dataset.edge)));
    get('path-status').textContent = route.status;
    get('path-detail').textContent = route.detail;
    pipeline.dataset.outcome = get('outcome').value;
  }
  stages.forEach(button => button.addEventListener('click', () => {
    stages.forEach(stage => {
      stage.classList.toggle('selected', stage === button);
      stage.setAttribute('aria-pressed', String(stage === button));
    });
    get('phase2-detail').textContent = details[button.dataset.stage];
  }));
  get('outcome').addEventListener('change', updatePath);
  get('use-embeddings').addEventListener('change', updatePath);
  new ResizeObserver(drawLinks).observe(pipeline);
  updatePath();
  drawLinks();
}
