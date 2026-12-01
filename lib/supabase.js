/**
 * RESQ AI — Server-side Supabase Database & Storage Client
 * Uses SUPABASE_SERVICE_ROLE_KEY strictly on the server.
 * NEVER import this file in frontend browser code.
 */

import { createClient } from '@supabase/supabase-js';

let cachedClient = null;

export function getSupabaseConfigStatus() {
  const url = process.env.SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'disaster-media';

  const configured =
    Boolean(url && url.startsWith('https://') && !url.includes('your-project-id')) &&
    Boolean(serviceKey && !serviceKey.includes('your_supabase_service_role_key_here'));

  return {
    configured,
    urlSet: Boolean(url && !url.includes('your-project-id')),
    anonKeySet: Boolean(anonKey && !anonKey.includes('your_supabase_anon_key_here')),
    serviceRoleSet: Boolean(serviceKey && !serviceKey.includes('your_supabase_service_role_key_here')),
    bucket
  };
}

export function getSupabaseAdmin() {
  const status = getSupabaseConfigStatus();
  if (!status.configured) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return cachedClient;
}

export async function testSupabaseConnection() {
  const status = getSupabaseConfigStatus();
  if (!status.configured) {
    return {
      connected: false,
      configured: false,
      message: 'Supabase environment variables are not configured yet.'
    };
  }

  try {
    const client = getSupabaseAdmin();
    const { error } = await client.from('incidents').select('id').limit(1);
    if (error) {
      return {
        connected: false,
        configured: true,
        message: `Supabase query error: ${error.message}`
      };
    }
    return {
      connected: true,
      configured: true,
      message: 'Connected to Supabase PostgreSQL successfully.'
    };
  } catch (err) {
    return {
      connected: false,
      configured: true,
      message: `Supabase connection failed: ${err.message}`
    };
  }
}

export async function uploadMediaToStorage({ fileName, buffer, mimeType, incidentId }) {
  const client = getSupabaseAdmin();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'disaster-media';
  if (!client) {
    return { uploaded: false, reason: 'Supabase is not configured.' };
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `incidents/${incidentId || 'unassigned'}/${Date.now()}_${safeName}`;

  const { error } = await client.storage.from(bucket).upload(storagePath, buffer, {
    contentType: mimeType,
    upsert: false
  });

  if (error) {
    return { uploaded: false, reason: error.message };
  }

  return {
    uploaded: true,
    bucket,
    storagePath
  };
}
