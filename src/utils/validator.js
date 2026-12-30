import {
  cinStructure,
  companyTypes,
  industryCodeReference,
  stateCodes,
} from '../data/cinCodes.js'

const CIN_LENGTH = 21
const MIN_INCORPORATION_YEAR = 1850
const LLPIN_PATTERN = /^([A-Z]{3})-?([0-9]{4})$/

function addError(errors, code, section, message) {
  errors.push({ code, section, message })
}

function countMatches(value, pattern) {
  return value.match(pattern)?.length ?? 0
}

function countErrorMessage(label, count, expected) {
  const noun = count === 1 ? label : `${label}s`
  return `Found ${count} ${noun}, expected ${expected}.`
}

function validateCin(normalized) {
  const errors = []
  const warnings = []
  const decoded = {}

  if (normalized.length !== CIN_LENGTH) {
    addError(
      errors,
      'CIN_LENGTH',
      'cin',
      `Found ${normalized.length} ${normalized.length === 1 ? 'character' : 'characters'}, expected ${CIN_LENGTH}. The incorrect section cannot be identified from length alone.`,
    )
    return {
      kind: 'CIN',
      normalized,
      formatValid: false,
      existenceVerified: false,
      errors,
      warnings,
      decoded,
    }
  }

  const segments = Object.fromEntries(
    cinStructure.map(({ section, start, end }) => [
      section,
      normalized.slice(start, end),
    ]),
  )

  if (!/^[LU]$/.test(segments.listingStatus)) {
    addError(
      errors,
      'CIN_LISTING_STATUS',
      'listingStatus',
      'Listing status must be L (listed) or U (unlisted).',
    )
  } else {
    decoded.listingStatus = {
      code: segments.listingStatus,
      name: segments.listingStatus === 'L' ? 'Listed' : 'Unlisted',
      asOf: 'CIN assignment; current listing status is not checked',
    }
  }

  if (!/^[0-9]{5}$/.test(segments.industryCode)) {
    addError(
      errors,
      'CIN_INDUSTRY_CODE',
      'industryCode',
      countErrorMessage('digit', countMatches(segments.industryCode, /[0-9]/g), 5),
    )
  } else {
    decoded.industryCode = {
      code: segments.industryCode,
      reference: industryCodeReference.scheme,
      activity: null,
    }
    warnings.push({
      code: 'INDUSTRY_MAPPING_UNCERTAIN',
      section: 'industryCode',
      message: industryCodeReference.note,
    })
  }

  if (!/^[A-Z]{2}$/.test(segments.stateCode)) {
    addError(
      errors,
      'CIN_STATE_CODE',
      'stateCode',
      countErrorMessage('letter', countMatches(segments.stateCode, /[A-Z]/g), 2),
    )
  } else {
    const state = stateCodes[segments.stateCode]
    decoded.stateCode = {
      code: segments.stateCode,
      name: state?.name ?? null,
    }
    if (!state) {
      addError(
        errors,
        'CIN_STATE_CODE_UNRECOGNISED',
        'stateCode',
        `${segments.stateCode} is not a recognised state code.`,
      )
    } else if (state.historical) {
      warnings.push({
        code: 'HISTORICAL_STATE_CODE',
        section: 'stateCode',
        message: `${segments.stateCode} is retained as a historical MCA state/territory code.`,
      })
    }
  }

  if (!/^[0-9]{4}$/.test(segments.incorporationYear)) {
    addError(
      errors,
      'CIN_INCORPORATION_YEAR',
      'incorporationYear',
      countErrorMessage('digit', countMatches(segments.incorporationYear, /[0-9]/g), 4),
    )
  } else {
    const incorporationYear = Number(segments.incorporationYear)
    decoded.incorporationYear = incorporationYear
    if (incorporationYear < MIN_INCORPORATION_YEAR) {
      addError(
        errors,
        'CIN_EARLY_YEAR',
        'incorporationYear',
        `Year ${incorporationYear} is too early. It must be ${MIN_INCORPORATION_YEAR} or later.`,
      )
    } else if (incorporationYear > new Date().getFullYear()) {
      addError(
        errors,
        'CIN_FUTURE_YEAR',
        'incorporationYear',
        `Incorporation year ${incorporationYear} cannot be in the future.`,
      )
    }
  }

  if (!/^[A-Z]{3}$/.test(segments.companyType)) {
    addError(
      errors,
      'CIN_COMPANY_TYPE',
      'companyType',
      countErrorMessage('letter', countMatches(segments.companyType, /[A-Z]/g), 3),
    )
  } else {
    const companyType = companyTypes[segments.companyType]
    decoded.companyType = {
      code: segments.companyType,
      name: companyType?.name ?? null,
    }
    if (!companyType) {
      addError(
        errors,
        'CIN_COMPANY_TYPE_UNRECOGNISED',
        'companyType',
        `${segments.companyType} is not a recognised company type code.`,
      )
    }
  }

  if (!/^[0-9]{6}$/.test(segments.registrationNumber)) {
    addError(
      errors,
      'CIN_REGISTRATION_NUMBER',
      'registrationNumber',
      countErrorMessage('digit', countMatches(segments.registrationNumber, /[0-9]/g), 6),
    )
  } else {
    decoded.registrationNumber = segments.registrationNumber
  }

  return {
    kind: 'CIN',
    normalized,
    formatValid: errors.length === 0,
    existenceVerified: false,
    errors,
    warnings,
    decoded,
  }
}

function validateLlpin(normalized) {
  const match = LLPIN_PATTERN.exec(normalized)
  const errors = []

  if (!match) {
    const letterCount = countMatches(normalized, /[A-Z]/g)
    const digitCount = countMatches(normalized, /[0-9]/g)
    const hyphenCount = countMatches(normalized, /-/g)

    if (letterCount !== 3) {
      addError(
        errors,
        'LLPIN_LETTER_SERIES',
        'letterSeries',
        countErrorMessage('letter', letterCount, 3),
      )
    }

    if (digitCount !== 4) {
      addError(
        errors,
        'LLPIN_NUMBER',
        'number',
        countErrorMessage('digit', digitCount, 4),
      )
    }

    if (!/^[A-Z0-9-]+$/.test(normalized)) {
      addError(
        errors,
        'LLPIN_CHARACTERS',
        'llpin',
        'Only letters, digits, and one optional hyphen are allowed.',
      )
    }

    if (
      hyphenCount > 1 ||
      (hyphenCount === 1 && normalized.indexOf('-') !== 3)
    ) {
      addError(
        errors,
        'LLPIN_SEPARATOR',
        'separator',
        'If present, the hyphen must follow the three-letter series.',
      )
    }
  }

  return {
    kind: 'LLPIN',
    normalized,
    formatValid: errors.length === 0,
    existenceVerified: false,
    errors,
    warnings: [],
    decoded: match
      ? {
          series: match[1],
          number: match[2],
          fullIdentifier: `${match[1]}-${match[2]}`,
          hyphenAdded: !normalized.includes('-'),
        }
      : {},
  }
}

export function validateIdentifier(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Identifier must be a string.')
  }

  const normalized = input.trim().toUpperCase()
  if (!normalized) {
    return {
      kind: null,
      normalized,
      formatValid: false,
      existenceVerified: false,
      errors: [
        {
          code: 'EMPTY_INPUT',
          section: 'input',
          message: 'Enter a CIN or LLPIN.',
        },
      ],
      warnings: [],
      decoded: {},
    }
  }

  if (normalized.length === CIN_LENGTH || (normalized.length >= 18 && normalized.length <= 22)) {
    return validateCin(normalized)
  }

  const resemblesLlpin =
    /^[A-Z0-9-]{6,10}$/.test(normalized) &&
    /[A-Z]/.test(normalized) &&
    /[0-9]/.test(normalized)

  if (normalized.length === 7 || normalized.length === 8 || resemblesLlpin) {
    return validateLlpin(normalized)
  }

  return {
    kind: null,
    normalized,
    formatValid: false,
    existenceVerified: false,
    errors: [
      {
        code: 'UNRECOGNIZED_IDENTIFIER_LENGTH',
        section: 'input',
        message:
          'Input is not a supported CIN or LLPIN length. CINs contain 21 characters; LLPINs contain seven characters, with an optional hyphen.',
      },
    ],
    warnings: [],
    decoded: {},
  }
}

export function validateIdentifiers(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Input must be a string containing one identifier per line.')
  }

  return input
    .split(/\r?\n/)
    .map((line, index) => ({ value: line.trim(), lineNumber: index + 1 }))
    .filter(({ value }) => value)
    .map(({ value, lineNumber }) => ({
      ...validateIdentifier(value),
      lineNumber,
    }))
}
