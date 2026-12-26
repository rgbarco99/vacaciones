import { describe, expect, it } from 'vitest'
import { importMasterKey, newMasterKeyBytes, newRecoveryCode, normalizeRecoveryCode, open, seal, unwrapMasterKey, wrapMasterKey } from './crypto'

describe('encryption', () => {
  it('opens with the password and with the recovery code, and with nothing else', async () => {
    const aRaw = newMasterKeyBytes()
    const sCode = newRecoveryCode()
    const oByPassword = await wrapMasterKey(aRaw, 'una contraseña larga')
    const oByCode = await wrapMasterKey(aRaw, sCode)
    expect(await unwrapMasterKey(oByPassword, 'una contraseña larga')).toEqual(aRaw)
    expect(await unwrapMasterKey(oByCode, normalizeRecoveryCode(` ${sCode.toLowerCase().replaceAll('-', ' ')} `))).toEqual(aRaw)
    expect(await unwrapMasterKey(oByPassword, 'una contraseña larga.')).toBeNull()
  })
  it('never writes the same text twice in the same way, and notices any change', async () => {
    const oKey = await importMasterKey(newMasterKeyBytes())
    const oFirst = await seal(oKey, '26,70 €')
    const oSecond = await seal(oKey, '26,70 €')
    expect(oFirst.data).not.toBe(oSecond.data)
    expect(await open(oKey, oFirst)).toBe('26,70 €')
    const sTampered = (oFirst.data[0] === 'A' ? 'B' : 'A') + oFirst.data.slice(1)
    await expect(open(oKey, { ...oFirst, data: sTampered })).rejects.toThrow()
  })
  it('makes codes of 32 symbols without lookalikes', () => {
    expect(newRecoveryCode()).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/)
  })
})
