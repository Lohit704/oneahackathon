import { sendJson } from './_http.js';
import { getGeminiConfigStatus } from '../lib/gemini.js';
import { getSupabaseConfigStatus, testSupabaseConnection } from '../lib/supabase.js';
import { checkYoloHealth } from '../lib/yolo.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Method not allowed. Use GET.' });
  }

  const gemini = getGeminiConfigStatus();
  const supabaseConfig = getSupabaseConfigStatus();
  const [supabaseLive, yolo] = await Promise.all([
    supabaseConfig.configured ? testSupabaseConnection() : Promise.resolve({ connected: false, configured: false, message: 'Supabase credentials not set.' }),
    checkYoloHealth()
  ]);

  return sendJson(res, 200, {
    service: 'RESQ AI Backend',
    timestamp: new Date().toISOString(),
    runtime: 'vercel-serverless-compatible',
    integrations: {
      gemini: {
        configured: gemini.configured,
        model: gemini.model
      },
      supabase: {
        configured: supabaseConfig.configured,
        connected: supabaseLive.connected,
        message: supabaseLive.message
      },
      yolo: {
        configured: yolo.configured,
        reachable: yolo.reachable,
        message: yolo.message
      }
    }
  });
}
