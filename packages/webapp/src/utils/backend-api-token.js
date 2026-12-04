import { getBearerToken } from '@defra/bng-utils-lib'
import { BACKEND_API } from './config.js'

const TOKEN_EXPIRY_BUFFER_SECONDS = 300
let cache = { token: null, expiresAt: 0 }

export const getBackendApiToken = async () => {
  if (cache.token && Date.now() < cache.expiresAt) {
    return cache.token
  }
  const data = await getBearerToken({
    url: `https://login.microsoftonline.com/${BACKEND_API.TENANT_ID}/oauth2/v2.0/token`,
    clientId: BACKEND_API.CLIENT_ID,
    clientSecret: BACKEND_API.CLIENT_SECRET,
    scope: BACKEND_API.SCOPE
  })
  cache = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in - TOKEN_EXPIRY_BUFFER_SECONDS) * 1000
  }
  return cache.token
}
