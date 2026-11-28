const TIERS = {
  serverless: { rate: 0.93 }
};

function calculateCosts(hours, days, kpis, documents) {
  if (!Number.isFinite(hours) || hours < 0 || hours > 24 ||
      !Number.isInteger(days) || days < 1 || days > 31 ||
      !Number.isFinite(kpis) || kpis < 0 || typeof documents !== 'boolean') {
    throw new RangeError('Invalid budget inputs');
  }
  const embeddings = kpis > 80 || documents;
  return {
    embeddings,
    tiers: Object.fromEntries(Object.entries(TIERS).map(([id, { rate }]) => {
      const usd = hours * days * rate + (embeddings ? 10 : 0);
      return [id, { usd, inr: usd * 85 }];
    }))
  };
}

if (typeof module !== 'undefined') module.exports = { calculateCosts };

if (typeof document !== 'undefined') {
  const get = id => document.getElementById(id);
  const fields = ['hours', 'days', 'kpis'];
  const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  let selectedStep = 'model';
  let result;

  function showStep() {
    const descriptions = {
      question: 'Natural-language questions enter the model; no fine-tuning required.',
      model: 'Qwen3-14B INT4/AWQ routes requests through vLLM on Container Apps Serverless T4. Native 32K context, no YaRN; idle compute costs $0.',
      math: 'PostgreSQL views perform standard KPI math first. Sandboxed Python is optional for pivots, sensitivity grids, or statistics.',
      answer: 'SQL tables go straight to the UI. FastAPI checks numbers in the model summary before showing it.',
      embedding: result.embeddings
        ? 'BGE-small-en-v1.5 · ONNX on CPU Container Apps + pgvector · estimated $10/month.'
        : 'Up to 60 KPIs/domain (~80 total): cache approved domain formulas in VRAM without embeddings. Larger catalogs or document search use hybrid retrieval.'
    };
    document.querySelectorAll('[data-step]').forEach(button => {
      const selected = button.dataset.step === selectedStep;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    get('step-detail').textContent = descriptions[selectedStep];
  }

  function updateCosts() {
    fields.forEach(id => { get(`${id}-value`).value = get(id).value; });
    result = calculateCosts(Number(get('hours').value), Number(get('days').value), Number(get('kpis').value), get('documents').checked);
    for (const [id, cost] of Object.entries(result.tiers)) {
      get(`${id}-usd`).replaceChildren(document.createTextNode(usd.format(cost.usd)), Object.assign(document.createElement('span'), { textContent: '/mo' }));
      get(`${id}-inr`).textContent = inr.format(cost.inr);
    }
    get('embedding-label').textContent = result.embeddings ? 'BGE-small + pgvector' : 'Static prompt · no embeddings';
    get('embedding-price').textContent = result.embeddings ? '+$10/mo' : '+$0/mo';
    document.querySelector('.embedding').classList.toggle('enabled', result.embeddings);
    get('cost-announcement').textContent = `T4 serverless estimate: ${usd.format(result.tiers.serverless.usd)} per month; ${inr.format(result.tiers.serverless.inr)}. Embeddings ${result.embeddings ? 'included' : 'off'}.`;
    showStep();
  }

  fields.forEach(id => get(id).addEventListener('input', updateCosts));
  get('documents').addEventListener('change', updateCosts);
  document.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
    selectedStep = button.dataset.step;
    showStep();
  }));
  updateCosts();
}
