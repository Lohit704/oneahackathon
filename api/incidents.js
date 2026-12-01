import { readJsonBody, sendJson } from './_http.js';
import { checkApiAuthorization, validateIncidentInput } from '../lib/validation.js';
import { getSupabaseAdmin } from '../lib/supabase.js';

export default async function handler(req, res) {
  const supabase = getSupabaseAdmin();

  if (req.method === 'GET') {
    if (!supabase) {
      return sendJson(res, 200, {
        source: 'local_only',
        supabaseConfigured: false,
        incidents: [],
        message: 'Supabase is not configured. Displaying local/demonstration state in browser.'
      });
    }

    const { data, error } = await supabase
      .from('incidents')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      return sendJson(res, 502, { error: `Failed to fetch incidents from Supabase: ${error.message}` });
    }
    return sendJson(res, 200, {
      source: 'supabase',
      supabaseConfigured: true,
      incidents: data || []
    });
  }

  if (req.method === 'POST') {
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

    const validation = validateIncidentInput(body);
    if (!validation.valid) {
      return sendJson(res, 400, { error: 'Incident validation failed.', details: validation.errors });
    }

    const record = {
      title: validation.sanitized.title,
      disaster_type: validation.sanitized.disasterType,
      status: 'active',
      severity: 'unknown',
      location_name: validation.sanitized.locationName,
      location_source: validation.sanitized.locationSource,
      latitude: validation.sanitized.latitude,
      longitude: validation.sanitized.longitude,
      incident_time: validation.sanitized.incidentTime,
      description: validation.sanitized.description,
      is_simulated: false
    };

    if (!supabase) {
      return sendJson(res, 201, {
        persisted: false,
        source: 'ephemeral',
        incident: { id: `local-${Date.now()}`, ...record },
        warning: 'Supabase is not configured; incident validated and returned for session use only.'
      });
    }

    const { data, error } = await supabase.from('incidents').insert(record).select().single();
    if (error) {
      return sendJson(res, 502, { error: `Supabase insert failed: ${error.message}` });
    }

    return sendJson(res, 201, { persisted: true, source: 'supabase', incident: data });
  }

  return sendJson(res, 405, { error: 'Method not allowed. Use GET or POST.' });
}
