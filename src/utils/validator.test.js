import assert from 'node:assert/strict'
import test from 'node:test'
import { companyTypes, stateCodes } from '../data/cinCodes.js'
import { validateIdentifier, validateIdentifiers } from './validator.js'

test('normalizes and decodes each CIN segment', () => {
  const result = validateIdentifier('  l17110mh1973plc019786  ')

  assert.equal(result.kind, 'CIN')
  assert.equal(result.normalized, 'L17110MH1973PLC019786')
  assert.equal(result.formatValid, true)
  assert.equal(result.existenceVerified, false)
  assert.deepEqual(result.decoded.listingStatus, {
    code: 'L',
    name: 'Listed',
    asOf: 'CIN assignment; current listing status is not checked',
  })
  assert.equal(result.decoded.industryCode.code, '17110')
  assert.equal(result.decoded.stateCode.name, 'Maharashtra')
  assert.equal(result.decoded.incorporationYear, 1973)
  assert.equal(result.decoded.companyType.name, 'Public Limited Company')
  assert.equal(result.decoded.registrationNumber, '019786')
  assert.ok(result.warnings.some(({ code }) => code === 'INDUSTRY_MAPPING_UNCERTAIN'))
})

test('validates and decodes the requested private Maharashtra CIN', () => {
  const result = validateIdentifier('U62013MH2023PTC411571')

  assert.equal(result.formatValid, true)
  assert.equal(result.kind, 'CIN')
  assert.equal(result.decoded.listingStatus.name, 'Unlisted')
  assert.equal(result.decoded.stateCode.name, 'Maharashtra')
  assert.equal(result.decoded.incorporationYear, 2023)
  assert.equal(result.decoded.companyType.name, 'Private Limited Company')
})

test('reports multiple CIN section errors independently', () => {
  const result = validateIdentifier('X12A4ZZ20XY1ABC12D45E')
  const errorsBySection = Object.fromEntries(
    result.errors.map(({ section, code }) => [section, code]),
  )

  assert.equal(result.formatValid, false)
  assert.equal(errorsBySection.listingStatus, 'CIN_LISTING_STATUS')
  assert.equal(errorsBySection.industryCode, 'CIN_INDUSTRY_CODE')
  assert.equal(errorsBySection.stateCode, 'CIN_STATE_CODE')
  assert.equal(errorsBySection.incorporationYear, 'CIN_INCORPORATION_YEAR')
  assert.equal(errorsBySection.registrationNumber, 'CIN_REGISTRATION_NUMBER')
})

test('reports invalid CIN length and unknown company type without claiming it is nonexistent', () => {
  const wrongLength = validateIdentifier('L17110MH1973PLC01978')
  const unknownType = validateIdentifier('U17110MH1973XYZ019786')

  assert.equal(wrongLength.errors[0].code, 'CIN_LENGTH')
  assert.equal(wrongLength.errors.length, 1)
  assert.equal(wrongLength.errors[0].section, 'cin')
  assert.match(wrongLength.errors[0].message, /Found 20 characters, expected 21/)
  assert.match(wrongLength.errors[0].message, /cannot be identified from length alone/)
  assert.equal(unknownType.formatValid, false)
  assert.equal(unknownType.decoded.companyType.name, null)
  assert.equal(
    unknownType.errors.find(({ section }) => section === 'companyType').message,
    'XYZ is not a recognised company type code.',
  )
  assert.equal(unknownType.existenceVerified, false)
})

test('reports exact digit and letter counts for malformed CIN sections', () => {
  const result = validateIdentifier('U12345MH202XPTC123456')
  const yearError = result.errors.find(({ section }) => section === 'incorporationYear')

  assert.equal(yearError.code, 'CIN_INCORPORATION_YEAR')
  assert.equal(yearError.message, 'Found 3 digits, expected 4.')
  assert.equal(
    result.warnings.find(({ code }) => code === 'INDUSTRY_MAPPING_UNCERTAIN').message,
    'Industry code: format checked only.',
  )
})

test('rejects incorporation years after the current year', () => {
  const futureYear = new Date().getFullYear() + 1
  const futureResult = validateIdentifier(
    `X12A45MH${futureYear}PLC12D456`,
  )

  assert.ok(futureResult.errors.some(({ code }) => code === 'CIN_FUTURE_YEAR'))
  assert.ok(futureResult.errors.some(({ code }) => code === 'CIN_LISTING_STATUS'))
  assert.ok(futureResult.errors.some(({ code }) => code === 'CIN_INDUSTRY_CODE'))
  assert.ok(futureResult.errors.some(({ code }) => code === 'CIN_REGISTRATION_NUMBER'))
})

test('rejects 1849 and accepts 1850 and the current incorporation year', () => {
  const tooEarly = validateIdentifier('U12345MH1849PTC123456')
  const minimumYear = validateIdentifier('U12345MH1850PTC123456')
  const currentYear = new Date().getFullYear()
  const currentYearResult = validateIdentifier(
    `U12345MH${currentYear}PTC123456`,
  )

  assert.equal(tooEarly.formatValid, false)
  assert.equal(
    tooEarly.errors.find(({ code }) => code === 'CIN_EARLY_YEAR').message,
    'Year 1849 is too early. It must be 1850 or later.',
  )
  assert.equal(minimumYear.formatValid, true)
  assert.equal(currentYearResult.formatValid, true)
})

test('accepts historical state codes and rejects unrecognised state codes', () => {
  const historical = validateIdentifier('U17110OR1973PLC019786')
  const unknown = validateIdentifier('U17110ZZ1973PLC019786')

  assert.equal(historical.formatValid, true)
  assert.equal(historical.decoded.stateCode.name, 'Odisha')
  assert.ok(historical.warnings.some(({ code }) => code === 'HISTORICAL_STATE_CODE'))
  assert.equal(unknown.formatValid, false)
  assert.equal(unknown.decoded.stateCode.name, null)
  assert.equal(
    unknown.errors.find(({ section }) => section === 'stateCode').message,
    'ZZ is not a recognised state code.',
  )
})

test('accepts every supported company type and state or ROC code', () => {
  const expectedCompanyTypes = [
    'PLC',
    'PTC',
    'OPC',
    'NPL',
    'GOI',
    'SGC',
    'FLC',
    'FTC',
    'GAP',
    'GAT',
    'ULL',
    'ULT',
  ]
  const expectedStateAliases = [
    'OR',
    'OD',
    'TG',
    'TS',
    'UR',
    'UT',
    'UK',
    'CT',
    'CG',
  ]

  assert.deepEqual(Object.keys(companyTypes).sort(), expectedCompanyTypes.sort())
  for (const companyType of expectedCompanyTypes) {
    const result = validateIdentifier(`U17110MH1973${companyType}019786`)
    assert.equal(result.formatValid, true, companyType)
    assert.ok(result.decoded.companyType.name, companyType)
  }

  const flc = validateIdentifier('U17110MH1973FLC019786')
  assert.equal(flc.formatValid, true)
  assert.equal(
    `${flc.decoded.companyType.code} · ${flc.decoded.companyType.name}`,
    'FLC · Financial lease company (public)',
  )

  for (const stateCode of Object.keys(stateCodes)) {
    const result = validateIdentifier(`U17110${stateCode}1973PLC019786`)
    assert.equal(result.formatValid, true, stateCode)
    assert.ok(result.decoded.stateCode.name, stateCode)
  }

  for (const stateCode of expectedStateAliases) {
    assert.ok(stateCodes[stateCode], stateCode)
  }
})

test('collects unknown state and company type errors independently', () => {
  const result = validateIdentifier('U17110ZZ1973XYZ019786')
  const messages = result.errors.map(({ message }) => message)

  assert.equal(result.formatValid, false)
  assert.ok(messages.includes('ZZ is not a recognised state code.'))
  assert.ok(messages.includes('XYZ is not a recognised company type code.'))
})

test('accepts LLPINs with or without the display hyphen and only decodes encoded fields', () => {
  const compact = validateIdentifier(' aab1234 ')
  const grouped = validateIdentifier('aab-1234')
  const invalid = validateIdentifier('A-12345')
  const shortNumber = validateIdentifier('AAB-123')

  assert.equal(compact.formatValid, true)
  assert.equal(compact.decoded.series, 'AAB')
  assert.equal(compact.decoded.number, '1234')
  assert.equal(compact.decoded.fullIdentifier, 'AAB-1234')
  assert.equal(compact.decoded.hyphenAdded, true)
  assert.equal(grouped.formatValid, true)
  assert.equal(grouped.decoded.series, compact.decoded.series)
  assert.equal(grouped.decoded.number, compact.decoded.number)
  assert.equal(grouped.decoded.fullIdentifier, 'AAB-1234')
  assert.equal(grouped.decoded.hyphenAdded, false)
  assert.equal(grouped.existenceVerified, false)
  assert.ok(invalid.errors.some(({ code }) => code === 'LLPIN_LETTER_SERIES'))
  assert.ok(invalid.errors.some(({ code }) => code === 'LLPIN_NUMBER'))
  assert.ok(invalid.errors.some(({ code }) => code === 'LLPIN_SEPARATOR'))
  assert.equal(
    shortNumber.errors.find(({ code }) => code === 'LLPIN_NUMBER').message,
    'Found 3 digits, expected 4.',
  )
})

test('parses multiple non-empty lines and ignores blank lines', () => {
  const results = validateIdentifiers(
    '\n L17110MH1973PLC019786 \r\nAAB-1234\n\n',
  )

  assert.equal(results.length, 2)
  assert.deepEqual(
    results.map(({ kind, formatValid, lineNumber }) => [
      kind,
      formatValid,
      lineNumber,
    ]),
    [
      ['CIN', true, 2],
      ['LLPIN', true, 3],
    ],
  )
})

test('returns a clear error for blank input and rejects non-string API arguments', () => {
  assert.equal(validateIdentifier(' \t').errors[0].code, 'EMPTY_INPUT')
  assert.throws(() => validateIdentifier(null), TypeError)
  assert.throws(() => validateIdentifiers([]), TypeError)
})
