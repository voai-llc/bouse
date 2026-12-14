// A failed request, from the VOAI server or from the person's own provider.
export class ApiError extends Error {
  status?: number
  code?: string
  chatId?: string
  /** The server itself reported the failure, so the connection was not lost. */
  answered?: boolean
  constructor(message: string, details: Partial<ApiError> = {}) {
    super(message)
    Object.assign(this, details)
  }
}
