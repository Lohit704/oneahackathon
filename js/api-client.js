/**
 * RESQ AI — Frontend API Client
 * Communicates strictly with /api/* serverless endpoints.
 * NEVER handles or stores API secrets on the client.
 */

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 30000);

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text || `HTTP ${res.status}` };
    }

    if (!res.ok) {
      const err = new Error(data.error || `Request failed with HTTP ${res.status}`);
      err.status = res.status;
      err.code = data.code;
      err.payload = data;
      throw err;
    }

    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export const apiClient = {
  getHealth: () => requestJson('/api/health'),
  getIncidents: () => requestJson('/api/incidents'),
  createIncident: (payload) =>
    requestJson('/api/incidents', { method: 'POST', body: JSON.stringify(payload) }),
  uploadMedia: (payload) =>
    requestJson('/api/upload', { method: 'POST', body: JSON.stringify(payload) }),
  analyzeMedia: (payload) =>
    requestJson('/api/analyze', { method: 'POST', body: JSON.stringify(payload), timeoutMs: 32000 }),
  runAgents: (payload) =>
    requestJson('/api/agents', { method: 'POST', body: JSON.stringify(payload), timeoutMs: 32000 }),
  reviewPlan: (payload) =>
    requestJson('/api/plans', { method: 'PATCH', body: JSON.stringify(payload) })
};
