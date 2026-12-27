import axios from 'axios'

const localApiFallback = 'http://localhost:5000'
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || localApiFallback
let csrfToken = null
let authSessionHandler = null

const unsafeMethods = new Set(['post', 'put', 'patch', 'delete'])

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
})

export const getApiError = (error) => {
  const response = error?.response

  return {
    status: response?.status ?? null,
    message: response?.data?.message || error?.message || 'Something went wrong.',
    data: response?.data ?? null,
  }
}

export const getApiErrorMessage = (error) => {
  const validationMessages = error?.data?.errors
    ?.map((item) => item?.msg)
    .filter(Boolean)

  return validationMessages?.[0] || error?.message || 'Something went wrong.'
}

export const registerAuthSessionHandler = (handler) => {
  authSessionHandler = handler
}

apiClient.interceptors.request.use((config) => {
  if (unsafeMethods.has(String(config.method || '').toLowerCase()) && csrfToken) {
    config.headers = config.headers || {}
    config.headers['X-CSRF-Token'] = csrfToken
  }
  return config
})

const captureCsrfToken = (response) => {
  const token = response?.headers?.['x-csrf-token']
  if (token) csrfToken = token
  return response
}

apiClient.interceptors.response.use(
  (response) => captureCsrfToken(response),
  (error) => {
    captureCsrfToken(error?.response)
    const config = error?.config || {}
    if (
      error?.response?.status === 401
      && authSessionHandler?.getAuthStatus?.() === 'authenticated'
      && !config.skipSessionExpiry
    ) {
      authSessionHandler.onSessionExpired?.()
    }
    return Promise.reject(getApiError(error))
  },
)

export { apiBaseUrl }
