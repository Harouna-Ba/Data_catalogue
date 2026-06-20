/**
 * Client PostgreSQL pour la plateforme Data Insight Hub
 * Remplace Supabase pour les opérations de base de données
 */

import { secureFetch } from "@/lib/api";

/**
 * Faire une requête à la base de données via l'API backend
 */
export async function queryDatabase(sql: string, params?: any[]) {
  try {
    const response = await secureFetch('/api/db/query', {
      method: 'POST',
      body: JSON.stringify({ sql, params }),
    });

    if (!response.ok) {
      throw new Error(`Database query failed: ${response.statusText}`);
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Database query error:', error);
    throw error;
  }
}

function getDevModeHeaders() {
  return localStorage.getItem('app_developer_mode') === 'true'
    ? { 'x-dev-mode': '1' }
    : {};
}

async function callProjectDatasetsApi(path: string, options: RequestInit = {}) {
  const response = await secureFetch(path, {
    ...options,
    headers: {
      ...getDevModeHeaders(),
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`API request failed: ${response.status} ${response.statusText} ${errorBody}`);
  }

  return response.json();
}

/**
 * Client PostgreSQL pour le frontend (accès sécurisé via API)
 */
export const pgClient = {
  // Profiles
  async getProfile(userId: string) {
    return queryDatabase(
      'SELECT * FROM profiles WHERE user_id = $1',
      [userId]
    );
  },

  async updateProfile(userId: string, data: { display_name?: string; preferences?: any }) {
    return queryDatabase(
      `UPDATE profiles SET display_name = COALESCE($1, display_name), 
       preferences = COALESCE($2, preferences) 
       WHERE user_id = $3 RETURNING *`,
      [data.display_name, JSON.stringify(data.preferences), userId]
    );
  },

  // User Roles
  async getUserRoles(userId: string) {
    return queryDatabase(
      'SELECT role FROM user_roles WHERE user_id = $1',
      [userId]
    );
  },

  async getAdminModelConfig() {
    const response = await secureFetch('/api/admin/model-config', {
      method: 'GET',
    });
    return response.json();
  },

  async saveAdminModelConfig(config: { model: string; apiKey: string }) {
    const response = await secureFetch('/api/admin/model-config', {
      method: 'POST',
      body: JSON.stringify(config),
    });
    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Model config save failed: ${response.status} ${response.statusText} ${errorBody}`);
    }
    return response.json();
  },

  // Projects
  async getProjects(userId: string) {
    return queryDatabase(
      'SELECT * FROM projects WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
  },

  async createProject(userId: string, id: string, name: string, disabled = false) {
    return queryDatabase(
      `INSERT INTO projects (id, user_id, name, disabled, updated_at) VALUES ($1, $2, $3, $4, NOW()) 
       ON CONFLICT (id, user_id) DO UPDATE SET name = EXCLUDED.name, disabled = EXCLUDED.disabled, updated_at = NOW() RETURNING *`,
      [id, userId, name, disabled]
    );
  },

  async updateProject(userId: string, projectId: string, name: string) {
    return queryDatabase(
      'UPDATE projects SET name = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      [name, projectId, userId]
    );
  },

  async deleteProject(userId: string, projectId: string) {
    return queryDatabase(
      'DELETE FROM projects WHERE id = $1 AND user_id = $2',
      [projectId, userId]
    );
  },

  // Project Datasets
  async getProjectDatasets(userId: string, projectId?: string) {
    const url = projectId ? `/api/project-datasets?projectId=${encodeURIComponent(projectId)}` : '/api/project-datasets';
    return callProjectDatasetsApi(url, { method: 'GET' });
  },

  async createProjectDataset(userId: string, dataset: any) {
    return callProjectDatasetsApi('/api/project-datasets', {
      method: 'POST',
      body: JSON.stringify({
        id: dataset.id,
        project_id: dataset.project_id,
        folder_id: dataset.folder_id,
        name: dataset.name,
        headers: dataset.headers,
        rows: dataset.rows,
        types: dataset.types,
        row_count: dataset.row_count || 0,
      }),
    });
  },

  async deleteColumnOverride(userId: string, datasetId: string, columnName: string) {
    return queryDatabase(
      'DELETE FROM column_overrides WHERE user_id = $1 AND dataset_id = $2 AND column_name = $3',
      [userId, datasetId, columnName]
    );
  },

  async updateProjectDataset(userId: string, datasetId: string, dataset: any) {
    return queryDatabase(
      `UPDATE project_datasets 
       SET name = COALESCE($1, name), 
           headers = COALESCE($2, headers),
           rows = COALESCE($3, rows),
           types = COALESCE($4, types),
           row_count = COALESCE($5, row_count)
       WHERE id = $6 AND user_id = $7 RETURNING *`,
      [
        dataset.name,
        dataset.headers ? JSON.stringify(dataset.headers) : null,
        dataset.rows ? JSON.stringify(dataset.rows) : null,
        dataset.types ? JSON.stringify(dataset.types) : null,
        dataset.row_count,
        datasetId,
        userId,
      ]
    );
  },

  async deleteProjectDataset(userId: string, datasetId: string) {
    return callProjectDatasetsApi(`/api/project-datasets/${encodeURIComponent(datasetId)}`, { method: 'DELETE' });
  },

  // Analyses
  async getAnalyses(userId: string, projectId?: string) {
    if (projectId) {
      return queryDatabase(
        'SELECT * FROM analyses WHERE user_id = $1 AND project_id = $2 ORDER BY created_at DESC',
        [userId, projectId]
      );
    }
    return queryDatabase(
      'SELECT * FROM analyses WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
  },

  async createAnalysis(userId: string, analysis: any) {
    return queryDatabase(
      `INSERT INTO analyses 
       (user_id, project_id, dataset_id, name, kind, content, summary) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        userId,
        analysis.project_id,
        analysis.dataset_id,
        analysis.name,
        analysis.kind || 'sql',
        analysis.content || '',
        analysis.summary,
      ]
    );
  },

  async updateAnalysis(userId: string, analysisId: string, analysis: any) {
    return queryDatabase(
      `UPDATE analyses 
       SET name = COALESCE($1, name),
           content = COALESCE($2, content),
           summary = COALESCE($3, summary)
       WHERE id = $4 AND user_id = $5 RETURNING *`,
      [analysis.name, analysis.content, analysis.summary, analysisId, userId]
    );
  },

  async deleteAnalysis(userId: string, analysisId: string) {
    return queryDatabase(
      'DELETE FROM analyses WHERE id = $1 AND user_id = $2',
      [analysisId, userId]
    );
  },

  // Snapshots
  async getSnapshots(userId: string, datasetId?: string) {
    if (datasetId) {
      return queryDatabase(
        'SELECT * FROM snapshots WHERE user_id = $1 AND dataset_id = $2 ORDER BY created_at DESC',
        [userId, datasetId]
      );
    }
    return queryDatabase(
      'SELECT * FROM snapshots WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
  },

  async createSnapshot(userId: string, snapshot: any) {
    return queryDatabase(
      `INSERT INTO snapshots 
       (user_id, project_id, dataset_id, label, headers, rows, row_count) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        userId,
        snapshot.project_id,
        snapshot.dataset_id,
        snapshot.label,
        JSON.stringify(snapshot.headers),
        JSON.stringify(snapshot.rows),
        snapshot.row_count || 0,
      ]
    );
  },

  async deleteSnapshot(userId: string, snapshotId: string) {
    return queryDatabase(
      'DELETE FROM snapshots WHERE id = $1 AND user_id = $2',
      [snapshotId, userId]
    );
  },

  // Column Overrides
  async getColumnOverrides(userId: string, datasetId?: string) {
    if (datasetId) {
      return queryDatabase(
        'SELECT * FROM column_overrides WHERE user_id = $1 AND dataset_id = $2',
        [userId, datasetId]
      );
    }
    return queryDatabase(
      'SELECT * FROM column_overrides WHERE user_id = $1',
      [userId]
    );
  },

  async createColumnOverride(userId: string, override: any) {
    return queryDatabase(
      `INSERT INTO column_overrides 
       (user_id, dataset_id, column_name, override_type) 
       VALUES ($1, $2, $3, $4) 
       ON CONFLICT (user_id, dataset_id, column_name) DO UPDATE SET override_type = $4
       RETURNING *`,
      [userId, override.dataset_id, override.column_name, override.override_type]
    );
  },
};

export default pgClient;
