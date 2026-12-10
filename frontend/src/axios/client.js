import axios from 'axios'

// Create axios instance with base URL
// In development: uses Vite proxy
// In production: uses same domain as frontend
const getBaseURL = () => {
  if (typeof globalThis !== 'undefined' && globalThis.__API_URL__) return globalThis.__API_URL__;
  return import.meta.env.MODE === 'development' ? '/' : import.meta.env.VITE_API_URL;
};

const apiClient = axios.create({
  baseURL: getBaseURL(),
  timeout: 10000,
})

// Add request interceptor to include JWT token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    throw error
  }
)

// Add response interceptor to handle 401 errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config.url.includes('/auth')) {
      // Clear token and user data on unauthorized
      localStorage.removeItem('token')
      localStorage.removeItem('currentUser')
      globalThis.location.href = '#/auth'
    }
    throw error
  }
)

// Export apiClient as named export for use in components
export { apiClient }

// The backend expects canonical UUIDs for resource path parameters.
// Validate at the API boundary, regardless of where an ID originated.
const uuidPathSegment = (id) => {
  if (typeof id !== 'string' || id.length !== 36 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new TypeError('Invalid resource ID: expected a UUID')
  }
  return encodeURIComponent(id)
}

// Auth endpoints
export const authAPI = {
  register: (username, email, password) =>
    apiClient.post('/api/auth/register', { username, email, password }),
  login: (username, password) =>
    apiClient.post('/api/auth/login', { username, password }),
}

// Server endpoints
export const serverAPI = {
  list: () => apiClient.get('/api/servers'),
  listAll: () => apiClient.get('/api/servers/all'),
  create: (name, description = '') =>
    apiClient.post('/api/servers', { name, description }),
  get: async (serverId) => apiClient.get(`/api/servers/${uuidPathSegment(serverId)}`),
  update: async (serverId, name, description) =>
    apiClient.put(`/api/servers/${uuidPathSegment(serverId)}`, { name, description }),
  delete: async (serverId) => apiClient.delete(`/api/servers/${uuidPathSegment(serverId)}`),
  join: async (serverId) => apiClient.post(`/api/servers/${uuidPathSegment(serverId)}/join`),
  leave: async (serverId) => apiClient.post(`/api/servers/${uuidPathSegment(serverId)}/leave`),
  addMember: async (serverId, userId) =>
    apiClient.post(`/api/servers/${uuidPathSegment(serverId)}/members`, { userId }),
  removeMember: async (serverId, userId) =>
    apiClient.delete(`/api/servers/${uuidPathSegment(serverId)}/members/${uuidPathSegment(userId)}`),
  banMember: async (serverId, userId, duration) =>
    apiClient.post(`/api/servers/${uuidPathSegment(serverId)}/bans/${uuidPathSegment(userId)}`, { duration }),
  unbanMember: async (serverId, userId) =>
    apiClient.delete(`/api/servers/${uuidPathSegment(serverId)}/bans/${uuidPathSegment(userId)}`),
  getBannedMembers: async (serverId) => apiClient.get(`/api/servers/${uuidPathSegment(serverId)}/bans`),
  getMembers: async (serverId) => apiClient.get(`/api/servers/${uuidPathSegment(serverId)}/members`),
}

// Channel endpoints
export const channelAPI = {
  list: async (serverId) =>
    apiClient.get(`/api/servers/${uuidPathSegment(serverId)}/channels`),
  create: async (serverId, name, description = '') =>
    apiClient.post(`/api/servers/${uuidPathSegment(serverId)}/channels`, { name, description }),
  get: async (serverId, channelId) =>
    apiClient.get(`/api/servers/${uuidPathSegment(serverId)}/channels/${uuidPathSegment(channelId)}`),
  update: async (serverId, channelId, name, description) =>
    apiClient.put(`/api/servers/${uuidPathSegment(serverId)}/channels/${uuidPathSegment(channelId)}`, {
      name,
      description,
    }),
  delete: async (serverId, channelId) =>
    apiClient.delete(`/api/servers/${uuidPathSegment(serverId)}/channels/${uuidPathSegment(channelId)}`),
}

// Message endpoints
export const messageAPI = {
  list: async (channelId, params = {}) =>
    apiClient.get(`/api/channels/${uuidPathSegment(channelId)}/messages`, { params }),
  create: async (channelId, content) =>
    apiClient.post(`/api/channels/${uuidPathSegment(channelId)}/messages`, { content }),
  update: async (channelId, messageId, content) =>
    apiClient.patch(`/api/channels/${uuidPathSegment(channelId)}/messages/${uuidPathSegment(messageId)}`, { content }),
  delete: async (channelId, messageId) =>
    apiClient.delete(`/api/channels/${uuidPathSegment(channelId)}/messages/${uuidPathSegment(messageId)}`),
}

export default apiClient
