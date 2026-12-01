import { readJsonBody, sendJson } from './_http.js';
import { checkApiAuthorization } from '../lib/validation.js';
import { runAgentPipeline } from '../lib/orchestrator.js';
import { getSupabaseAdmin } from '../lib/supabase.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed. Use POST.' });
  }

  const auth = checkApiAuthorization(req);
  if (!auth.authorized) {
    return sendJson(res, 401, { error: auth.error });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  if (!body || typeof body !== 'object' || !body.incident) {
    return sendJson(res, 400, { error: 'Request body must include an incident object.' });
  }

  try {
    const pipelineResult = await runAgentPipeline(body);

    const supabase = getSupabaseAdmin();
    const incidentId = body.incident?.id;
    if (supabase && incidentId && /^[0-9a-f-]{36}$/i.test(incidentId)) {
      const logRows = pipelineResult.logs.map((entry) => ({
        incident_id: incidentId,
        run_id: entry.runId,
        agent_name: entry.agentName,
        status: entry.status,
        input_payload: entry.inputSummary || {},
        output_payload: entry.outputPayload || {},
        error_message: entry.errorMessage,
        duration_ms: entry.durationMs
      }));
      await supabase.from('ai_agent_logs').insert(logRows);
    }

    return sendJson(res, 200, {
      ok: true,
      ...pipelineResult
    });
  } catch (err) {
    return sendJson(res, 500, {
      error: `Agent pipeline orchestration failed: ${err.message}`
    });
  }
}
