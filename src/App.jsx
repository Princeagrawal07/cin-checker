import { useEffect, useRef, useState } from 'react'
import { validateIdentifiers } from './utils/validator.js'
import './App.css'

const sampleIdentifiers = 'U12345MH2020PTC123456\nAAB-1234'

function ResultFields({ result }) {
  const { decoded, kind } = result
  const fields =
    kind === 'CIN'
      ? [
          ['Type', 'Company'],
          [
            'Listing status',
            decoded.listingStatus &&
              `${decoded.listingStatus.code} · ${decoded.listingStatus.name}`,
          ],
          ['Industry code', decoded.industryCode?.code],
          [
            'State / territory',
            decoded.stateCode &&
              `${decoded.stateCode.code} · ${decoded.stateCode.name ?? 'Unmapped code'}`,
          ],
          ['Incorporation year', decoded.incorporationYear],
          [
            'Company type',
            decoded.companyType &&
              `${decoded.companyType.code} · ${decoded.companyType.name ?? 'Unmapped code'}`,
          ],
          ['Registration number', decoded.registrationNumber],
        ]
      : kind === 'LLPIN'
        ? [
            ['Type', 'LLP'],
            ['Listed', 'Not applicable'],
            ['State and year', 'Not available from LLPIN'],
            ['Letter series', decoded.series],
            ['Number series', decoded.number],
            ['LLPIN', decoded.fullIdentifier],
          ]
        : []

  const availableFields = fields.filter(([, value]) => value !== undefined)
  if (availableFields.length === 0) return null

  return (
    <dl className={`result-fields ${kind === 'LLPIN' ? 'result-fields-llpin' : ''}`}>
      {availableFields.map(([label, value]) => (
        <div className="result-field" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function getErrorSectionLabel(section) {
  const labels = {
    cin: 'CIN',
    companyType: 'company type',
    incorporationYear: 'incorporation year',
    industryCode: 'industry code',
    letterSeries: 'letter series',
    listingStatus: 'listing status',
    llpin: 'LLPIN',
    number: 'number series',
    registrationNumber: 'registration number',
    separator: 'separator',
    stateCode: 'state code',
  }
  return labels[section] ?? section
}

function getResultSummary(result) {
  if (!result.formatValid) {
    const firstError = result.errors[0]?.message ?? 'Invalid identifier format.'
    const remainingErrors = result.errors.length - 1
    return `${firstError}${remainingErrors > 0 ? ` +${remainingErrors} more` : ''}`
  }

  if (result.kind === 'LLPIN') return 'LLP'
  if (result.kind !== 'CIN') return ''

  const { companyType, incorporationYear, listingStatus, stateCode } = result.decoded
  return [
    'Company',
    listingStatus?.name,
    stateCode?.name,
    incorporationYear,
    companyType?.name,
  ]
    .filter((value) => value !== undefined && value !== null)
    .join(' · ')
}

function ResultCard({ result }) {
  const { duplicateOfLine, errors, formatValid, kind, lineNumber, normalized, warnings } =
    result
  const hyphenAdded = kind === 'LLPIN' && result.decoded.hyphenAdded

  return (
    <details
      className={`result-card ${formatValid ? 'result-card-valid' : 'result-card-invalid'}`}
    >
      <summary className="result-card-heading">
        <div className="result-identity">
          <span className="result-index">LINE {lineNumber}</span>
          <div className="result-name">
            <code>{normalized || 'Blank input'}</code>
            <span className="result-summary-text">{getResultSummary(result)}</span>
            {duplicateOfLine && (
              <span className="duplicate-label">Duplicate of line {duplicateOfLine}</span>
            )}
          </div>
        </div>
        <span
          className={`format-badge ${formatValid ? 'format-badge-valid' : 'format-badge-invalid'}`}
        >
          <span className="badge-dot" aria-hidden="true" />
          {formatValid ? 'Format valid' : 'Invalid'}
        </span>
        <span className="result-expand-icon" aria-hidden="true" />
      </summary>

      <div className="result-body">
        <ResultFields result={result} />

        {errors.length > 0 && (
          <ul className="message-list error-list" aria-label="Format errors">
            {errors.map((error) => (
              <li key={`${error.code}-${error.section}`}>
                <strong>{getErrorSectionLabel(error.section)}:</strong> {error.message}
              </li>
            ))}
          </ul>
        )}

        {(hyphenAdded || warnings.length > 0) && (
          <ul className="message-list warning-list" aria-label="Notes">
            {hyphenAdded && (
              <li key="hyphen-added">
                Hyphen added. The standard form is {result.decoded.fullIdentifier}
              </li>
            )}
            {warnings.map((warning) => (
              <li key={warning.code}>{warning.message}</li>
            ))}
          </ul>
        )}
      </div>
    </details>
  )
}

function markDuplicates(results) {
  const firstLineByValue = new Map()

  return results.map((result) => {
    const key =
      result.kind === 'LLPIN' && result.formatValid
        ? result.normalized.replace('-', '')
        : result.normalized
    const duplicateOfLine = firstLineByValue.get(key)

    if (duplicateOfLine !== undefined) {
      return { ...result, duplicateOfLine }
    }

    firstLineByValue.set(key, result.lineNumber)
    return result
  })
}

function App() {
  const [input, setInput] = useState('')
  const [results, setResults] = useState(null)
  const [formError, setFormError] = useState('')
  const [invalidOnly, setInvalidOnly] = useState(false)
  const inputRef = useRef(null)
  const resultsRef = useRef(null)
  const scrollToResultsAfterKeyboardRef = useRef(false)

  useEffect(() => {
    if (!results || !scrollToResultsAfterKeyboardRef.current) return

    scrollToResultsAfterKeyboardRef.current = false
    const timeoutId = window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 350)

    return () => window.clearTimeout(timeoutId)
  }, [results])

  function handleSubmit(event) {
    event.preventDefault()
    if (!input.trim()) {
      setResults(null)
      setFormError('Add a CIN or LLPIN to get started.')
      return
    }

    inputRef.current?.blur()
    scrollToResultsAfterKeyboardRef.current = true
    setResults(markDuplicates(validateIdentifiers(input)))
    setFormError('')
  }

  function handleInputChange(event) {
    setInput(event.target.value)
    setResults(null)
    setFormError('')
  }

  function handleClear() {
    setInput('')
    setResults(null)
    setFormError('')
  }

  function handleExample() {
    setInput(sampleIdentifiers)
    setResults(null)
    setFormError('')
  }

  const validCount = results?.filter((result) => result.formatValid).length ?? 0
  const invalidCount = results ? results.length - validCount : 0
  const visibleResults = invalidOnly
    ? results?.filter((result) => !result.formatValid)
    : results
  const inputLineCount = input.split(/\r?\n/).filter((line) => line.trim()).length

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="https://www.filesure.in/" aria-label="FileSure home">
          <img className="brand-logo" src="/filesure-logo.png" alt="FileSure" />
        </a>
        <div className="topbar-note">
          <span className="live-dot" aria-hidden="true" />
          Browser-based format check
        </div>
      </header>

      <main className="page-main">
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">BUSINESS IDENTITY TOOLKIT</p>
          <h1 id="page-title">
            Know the format. <em>Decode the details.</em>
          </h1>
          <p className="intro-copy">
            Check Indian company and LLP identifiers in seconds. Paste one or
            many — we’ll break down each CIN and check the shape of every LLPIN.
          </p>
        </section>

        <section className="checker-layout" aria-label="Identifier checker">
          <form className="input-panel" onSubmit={handleSubmit}>
            <div className="panel-heading">
              <div>
                <p className="section-kicker">IDENTIFIER CHECKER</p>
                <h2>Start with an ID</h2>
              </div>
              <span className="input-count">
                {inputLineCount} {inputLineCount === 1 ? 'line' : 'lines'}
              </span>
            </div>

            <label htmlFor="identifier-input" className="input-label">
              CIN or LLPIN
            </label>
            <textarea
              id="identifier-input"
              ref={inputRef}
              name="identifiers"
              value={input}
              onChange={handleInputChange}
              placeholder={'Paste identifiers here\nOne per line'}
              spellCheck="false"
              autoCapitalize="characters"
              aria-describedby={formError ? 'input-error' : 'input-hint'}
              aria-invalid={Boolean(formError)}
            />
            {formError ? (
              <p className="input-error" id="input-error" role="alert">{formError}</p>
            ) : (
              <p className="input-hint" id="input-hint">
                Spaces are trimmed and lowercase letters are normalized.
              </p>
            )}

            <div className="form-actions">
              <button className="primary-button" type="submit">
                Check identifiers
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M4.2 10h11.6m-4.8-4.8 4.8 4.8-4.8 4.8"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button className="text-button" type="button" onClick={handleExample}>
                Try an example
              </button>
              {input && (
                <button className="text-button clear-button" type="button" onClick={handleClear}>
                  Clear
                </button>
              )}
            </div>
            <p className="local-note">
              <span aria-hidden="true">↳</span> Checks run in your browser. No MCA lookup is performed.
            </p>
          </form>

          <aside className="guide-panel" aria-labelledby="guide-title">
            <div className="guide-top">
              <span className="guide-symbol" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M4 7.5h16M4 12h10M4 16.5h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  <circle cx="18" cy="15.5" r="3" stroke="currentColor" strokeWidth="1.6" />
                  <path d="m16.8 15.5.8.8 1.6-1.7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="guide-label">QUICK GUIDE</span>
            </div>
            <h2 id="guide-title">What gets checked?</h2>
            <div className="format-guide">
              <div className="guide-row">
                <span className="guide-number">01</span>
                <div>
                  <strong>CIN · 21 characters</strong>
                  <code>L 00000 XX 0000 XXX 000000</code>
                </div>
              </div>
              <div className="guide-row">
                <span className="guide-number">02</span>
                <div>
                  <strong>LLPIN · 3 letters + 4 digits</strong>
                  <code>ABC-0000 or ABC0000</code>
                </div>
              </div>
            </div>
            <div className="guide-footnote">
              <span className="footnote-mark" aria-hidden="true">!</span>
              <p>
                Industry activity labels can vary across historical NIC revisions.
              </p>
            </div>
          </aside>
        </section>

        {results && (
          <section
            className="results-section"
            aria-labelledby="results-title"
            aria-live="polite"
            ref={resultsRef}
          >
            <div className="results-disclaimer">
              <span className="note-icon" aria-hidden="true">i</span>
              <p>Format check only. This does not confirm the company or LLP exists.</p>
            </div>
            <div className="results-heading">
              <div>
                <p className="section-kicker">YOUR RESULTS</p>
                <h2 id="results-title">Format check complete</h2>
              </div>
              <div className="results-controls">
                <label className="invalid-filter">
                  <input
                    type="checkbox"
                    checked={invalidOnly}
                    onChange={(event) => setInvalidOnly(event.target.checked)}
                  />
                  <span>Invalid only</span>
                </label>
                <div className="result-summary" aria-label={`${results.length} results`}>
                  <span><strong>{validCount}</strong> format valid</span>
                  <span className="summary-divider" aria-hidden="true" />
                  <span>
                    <strong>{invalidCount}</strong>{' '}
                    {invalidCount === 1 ? 'needs' : 'need'} attention
                  </span>
                </div>
              </div>
            </div>
            {visibleResults.length > 0 ? (
              <div className="result-list">
                {visibleResults.map((result) => (
                  <ResultCard
                    key={`${result.lineNumber}-${result.normalized}`}
                    result={result}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-results">
                {results.length === 0
                  ? 'No non-empty lines were found. Add an identifier and check again.'
                  : 'No invalid identifiers in this batch.'}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="page-footer">
        <img className="footer-logo" src="/filesure-logo.png" alt="FileSure" />
        <span>Take-home project for FileSure</span>
      </footer>
    </div>
  )
}

export default App
