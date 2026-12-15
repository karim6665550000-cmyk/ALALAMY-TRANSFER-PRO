import express from 'express';
import { resolve } from 'node:path';
import { createStore } from './store.js';
import { createImprovementEngine } from './self-improvement.js';

const app = express();
app.use(express.json({ limit: '16kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

const store = await createStore(resolve(process.env.ALEXA_DATA_DIR || './data', 'improvements.json'));
const engine = createImprovementEngine({ store });
const ownerToken = process.env.ALEXA_OWNER_TOKEN;

function requireOwner(req, res, next) {
  if (!ownerToken) return res.status(503).json({ error: 'Owner approval is not configured on this server' });
  const supplied = req.get('authorization') || '';
  if (supplied !== `Bearer ${ownerToken}`) return res.status(401).json({ error: 'Owner authentication required' });
  next();
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'alexa-self-improvement', mode: 'proposal-only' }));

app.post('/api/improvement/feedback', (req, res) => {
  try { res.status(201).json({ feedback: engine.addFeedback(req.body || {}) }); }
  catch (error) { res.status(400).json({ error: error.message }); }
});

app.get('/api/improvement/feedback', requireOwner, (_req, res) => res.json({ feedback: engine.listFeedback() }));
app.get('/api/improvement/proposals', requireOwner, (_req, res) => res.json({ proposals: engine.listProposals() }));

app.post('/api/improvement/proposals', requireOwner, (req, res) => {
  try { res.status(201).json({ proposal: engine.createProposal(req.body || {}) }); }
  catch (error) { res.status(400).json({ error: error.message }); }
});

app.post('/api/improvement/proposals/:id/approve', requireOwner, (req, res) => {
  try {
    const proposal = engine.approveProposal(req.params.id, req.body?.confirm === true);
    res.json({ proposal, nextStep: 'Manual code review and CI are still required. No files were changed or deployed.' });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON body' });
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT || 8787);
app.listen(port, () => console.log(`Alexa improvement API listening on ${port}`));
