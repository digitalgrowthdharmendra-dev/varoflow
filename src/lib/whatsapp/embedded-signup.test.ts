import { afterEach, describe, expect, it, vi } from 'vitest'

import { exchangeCodeForToken, generateTwoStepPin, parseEmbeddedSignupBody } from './embedded-signup'

describe('parseEmbeddedSignupBody', () => {
  it('accepts a complete payload and trims it', () => {
    expect(parseEmbeddedSignupBody({ code: ' abc ', phone_number_id: '106540352242922', waba_id: '524126980791429' })).toEqual({
      ok: true,
      value: { code: 'abc', phoneNumberId: '106540352242922', wabaId: '524126980791429' },
    })
  })
  it('rejects missing code, non-numeric ids and non-objects', () => {
    expect(parseEmbeddedSignupBody({ phone_number_id: '1065403', waba_id: '5241269' }).ok).toBe(false)
    expect(parseEmbeddedSignupBody({ code: 'x', phone_number_id: '+91 98765', waba_id: '5241269' }).ok).toBe(false)
    expect(parseEmbeddedSignupBody({ code: 'x', phone_number_id: '1065403', waba_id: 'abc' }).ok).toBe(false)
    expect(parseEmbeddedSignupBody(null).ok).toBe(false)
  })
})

describe('generateTwoStepPin', () => {
  it('always returns exactly six digits', () => {
    for (let i = 0; i < 200; i++) expect(generateTwoStepPin()).toMatch(/^\d{6}$/)
  })
})

describe('exchangeCodeForToken', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('calls oauth/access_token with app id, first app secret and code', async () => {
    vi.stubEnv('META_APP_ID', '123')
    vi.stubEnv('META_APP_SECRET', 'secret-one, secret-two')
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ access_token: 'EAAB', token_type: 'bearer' })))
    vi.stubGlobal('fetch', fetchMock)

    await expect(exchangeCodeForToken('the-code')).resolves.toBe('EAAB')
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toMatch(/\/oauth\/access_token$/)
    expect(url.searchParams.get('client_id')).toBe('123')
    expect(url.searchParams.get('client_secret')).toBe('secret-one')
    expect(url.searchParams.get('code')).toBe('the-code')
  })

  it('maps a Meta rejection to a 400 with a retry hint', async () => {
    vi.stubEnv('META_APP_ID', '123')
    vi.stubEnv('META_APP_SECRET', 's')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: 'expired' } }), { status: 400 })))
    await expect(exchangeCodeForToken('old')).rejects.toMatchObject({ status: 400 })
  })

  it('refuses when the app is not configured', async () => {
    vi.stubEnv('META_APP_ID', '')
    await expect(exchangeCodeForToken('c')).rejects.toMatchObject({ status: 503 })
  })
})
