import { readJsonBody, sendJson } from './_http.js';
import { checkApiAuthorization } from '../lib/validation.js';
import { getSupabaseAdmin } from '../lib/supabase.js';

export default async function handler(req, res) {
  const supabase = getSupabaseAdmin();

  if (req.method === 'GET') {
    if (!supabase) {
      return sendJson(res, 200, {
        source: 'local_only',
        plans: [],
        message: 'Supabase not configured; plans managed in local session.'
      });
    }

    const { data, error } = await supabase
      .from('response_plans')
      .select('*, response_recommendations(*)')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      return sendJson(res, 502, { error: error.message });
    }
    return sendJson(res, 200, { source: 'supabase', plans: data || [] });
  }

  if (req.method === 'POST' || req.method === 'PATCH') {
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

    const allowedStatus = ['pending_review', 'approved', 'rejected'];
    const approvalStatus = body.approvalStatus || 'pending_review';
    if (!allowedStatus.includes(approvalStatus)) {
      return sendJson(res, 400, { error: `Invalid approvalStatus "${approvalStatus}".` });
    }

    if (!supabase || !body.planId || !/^[0-9a-f-]{36}$/i.test(body.planId)) {
      return sendJson(res, 200, {
        persisted: false,
        approvalStatus,
        reviewedAt: new Date().toISOString(),
        reviewerNotes: body.reviewerNotes || '',
        humanConfirmed: true
      });
    }

    const { data, error } = await supabase
      .from('response_plans')
      .update({
        approval_status: approvalStatus,
        reviewer_notes: body.reviewerNotes || '',
        approved_at: approvalStatus === 'approved' ? new Date().toISOString() : null
      })
      .eq('id', body.planId)
      .select()
      .single();

    if (error) {
      return sendJson(res, 502, { error: error.message });
    }
    return sendJson(res, 200, { persisted: true, plan: data });
  }

  return sendJson(res, 405, { error: 'Method not allowed.' });
}
