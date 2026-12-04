import { getBackendApiToken } from '../backend-api-token.js'
import { getBearerToken } from '@defra/bng-utils-lib'
import { BACKEND_API } from '../config.js'

jest.mock('@defra/bng-utils-lib', () => ({
  ...jest.requireActual('@defra/bng-utils-lib'),
  getBearerToken: jest.fn()
}))
describe('getBackendApiToken', () => {
  beforeAll(() => {
    Object.assign(BACKEND_API, {
      TENANT_ID: 'test-tenant-id',
      CLIENT_ID: 'id',
      CLIENT_SECRET: 'secret', // pragma: allowlist secret
      SCOPE: 'api://test/.default'
    })
  })
  afterEach(() => {
    jest.restoreAllMocks()
    getBearerToken.mockReset()
  })
  it('requests a token, caches it, and refreshes after expiry', async () => {
    getBearerToken.mockResolvedValue({
      access_token: 'tok1',
      expires_in: 3600
    })
    expect(await getBackendApiToken()).toEqual('tok1')
    expect(await getBackendApiToken()).toEqual('tok1')
    expect(getBearerToken).toHaveBeenCalledTimes(1)
    expect(getBearerToken).toHaveBeenCalledWith({
      url: 'https://login.microsoftonline.com/test-tenant-id/oauth2/v2.0/token',
      clientId: 'id',
      clientSecret: 'secret', // pragma: allowlist secret
      scope: 'api://test/.default'
    })
    const now = Date.now()
    jest.spyOn(Date, 'now').mockReturnValue(now + 3600 * 1000)

    getBearerToken.mockResolvedValue({
      access_token: 'tok2',
      expires_in: 3600
    })
    expect(await getBackendApiToken()).toEqual('tok2')
    expect(getBearerToken).toHaveBeenCalledTimes(2)
  })
})
