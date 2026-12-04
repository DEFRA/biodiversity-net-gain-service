import constants from '../../utils/constants.js'
import { BACKEND_API } from '../../utils/config.js'
import { deleteBlobFromContainers } from '../../utils/azure-storage.js'
import { getBackendApiToken } from '../../utils/backend-api-token.js'
import { logger } from '@defra/bng-utils-lib'
import wreck from '@hapi/wreck'

const getGainSiteApiUrl = bgsNumber => {
  const url = new URL(`${BACKEND_API.BASE_URL}gainsite/${bgsNumber}`)
  if (BACKEND_API.CODE_QUERY_PARAMETER) {
    url.searchParams.set('code', BACKEND_API.CODE_QUERY_PARAMETER)
  }
  return url
}

const getStatusErrorMessage = status => {
  switch (status.toLowerCase()) {
    case 'active':
      return 'This gain site registration is not complete - wait until you have confirmation.'
    case 'rejected':
      return 'This reference is for a rejected application - enter a reference for an approved gain site.'
    case 'removed':
    case 'internally-removed':
      return 'This reference is for a gain site which is no longer registered.'
    case 'inactive':
      return 'This reference is for a gain site which has been withdrawn from registration.'
    default:
      return 'There was a problem checking your gain site reference - please try again later.'
  }
}
const getBackendApiHeaders = async () => ({
  Authorization: `Bearer ${await getBackendApiToken()}`
})
const checkBGSNumber = async (bgsNumber, hrefId) => {
  let errorText
  // Allow a specific mock value for acceptance tests so that we don't need to add test
  // values to the production system. If mock value is set and matches what is entered,
  // then don't call API and don't raise an error
  if (BACKEND_API.MOCK_BGS_FOR_ACCEPTANCE && bgsNumber === BACKEND_API.MOCK_BGS_FOR_ACCEPTANCE) {
    return null
  }

  if (!bgsNumber.trim()) {
    errorText = 'Enter your biodiversity gain site number'
  } else {
    const gainsiteUrl = getGainSiteApiUrl(bgsNumber)
    try {
      logger.info(`Calling gain site API: ${gainsiteUrl.host}`)
      const { payload } = await wreck.get(gainsiteUrl.href, {
        json: true,
        headers: await getBackendApiHeaders()
      })

      if (payload.gainsiteStatus !== 'Registered') {
        errorText = getStatusErrorMessage(payload.gainsiteStatus)
      }
    } catch (err) {
      logger.error(`Gain site API call failed: ${err.output?.statusCode ?? ''} ${err.message}`)
      errorText = 'The gain site reference was not recognised - enter a reference for an approved gain site.'
    }
  }

  if (errorText) {
    return [{
      text: errorText,
      href: hrefId
    }]
  }

  return null
}

const handlers = {
  get: async (request, h) => {
    const bgsNumber = request.yar.get(constants.redisKeys.BIODIVERSITY_NET_GAIN_NUMBER)
    return h.view(constants.views.DEVELOPER_BNG_NUMBER, {
      bgsNumber
    })
  },
  post: async (request, h) => {
    const bgsNumber = request.payload.bgsNumber?.trim()
    const error = await checkBGSNumber(bgsNumber, '#bgsNumber')
    if (error) {
      request.yar.clear(constants.redisKeys.BIODIVERSITY_NET_GAIN_NUMBER)
      return h.view(constants.views.DEVELOPER_BNG_NUMBER, {
        bgsNumber,
        err: error
      })
    } else {
      const currentBGSNumber = request.yar.get(constants.redisKeys.BIODIVERSITY_NET_GAIN_NUMBER)
      if (currentBGSNumber === bgsNumber) {
        return h.redirect(request.yar.get(constants.redisKeys.REFERER, true) || request.yar.get(constants.redisKeys.DEVELOPER_REFERER, true) || constants.routes.DEVELOPER_UPLOAD_METRIC)
      }

      const metricUploadLocation = request.yar.get(constants.redisKeys.DEVELOPER_METRIC_LOCATION)
      await deleteBlobFromContainers(metricUploadLocation)

      request.yar.clear(constants.redisKeys.DEVELOPER_METRIC_LOCATION)
      request.yar.clear(constants.redisKeys.DEVELOPER_OFF_SITE_GAIN_CONFIRMED)

      request.yar.set(constants.redisKeys.BIODIVERSITY_NET_GAIN_NUMBER, bgsNumber)
      return h.redirect(request.yar.get(constants.redisKeys.DEVELOPER_REFERER, true) || constants.routes.DEVELOPER_UPLOAD_METRIC)
    }
  }
}

export default [{
  method: 'GET',
  path: constants.routes.DEVELOPER_BNG_NUMBER,
  handler: handlers.get
}, {
  method: 'POST',
  path: constants.routes.DEVELOPER_BNG_NUMBER,
  handler: handlers.post
}]
