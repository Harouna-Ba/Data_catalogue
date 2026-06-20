const API_URL = import.meta.env.VITE_API_URL || import.meta.env.REACT_APP_API_URL || '';

function getAuthHeaders() {
  const token = localStorage.getItem('session_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function postJson(path: string, body: any) {
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.error || `${response.status} ${response.statusText}`);
  }
  return response.json();
}

export async function invokeDbProxy(body: any) {
  return postJson('/api/db-proxy', body);
}

export async function sendPipelineAlert(body: any) {
  return postJson('/api/pipeline-alert', body);
}

export async function sendAnalyticsChat(body: any) {
  return postJson('/api/analytics-chat', body);
}
