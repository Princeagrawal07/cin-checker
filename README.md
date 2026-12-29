# FileSure CIN and LLPIN checker

The validation engine is in `src/utils/validator.js`. It exports:

- `validateIdentifier(value)` for one CIN or LLPIN.
- `validateIdentifiers(text)` for multiple newline-separated identifiers. Blank lines are ignored.

Both functions normalize surrounding whitespace and convert identifiers to uppercase. Results distinguish structural `formatValid` from existence: `existenceVerified` is always `false` because validation does not query MCA. CIN results contain segment-level errors and partial decoded fields. LLPIN results expose only its letter series and numeric identifier; they do not infer company details that are not encoded in the LLPIN.

## Code references and limitations

The 21-character CIN layout and its field positions follow the Ministry of Corporate Affairs' CIN and company/LLP master-data conventions. State/territory, ROC, and company-type reference codes are in `src/data/cinCodes.js`. Codes absent from those mappings are reported as invalid; a format-valid code does not confirm that a company exists.

MCA's master-data page returned HTTP 403 during implementation, so these lists are based on non-official secondary references and are not represented as an authoritative or exhaustive MCA history:

- [FalconEbiz CIN format and state/ROC codes](https://www.falconebiz.com/blogs/cin-number-meaning-format-and-state-codes-explained.html) — state, historical, and ROC-specific codes.
- [Tax2win CIN guide](https://tax2win.in/guide/corporate-identification-number-cin) and [Paisabazaar CIN guide](https://www.paisabazaar.com/business-loan/what-is-cin-number/) — company-type codes and descriptions.
- [IncorpX CIN guide](https://www.incorpx.io/blog/cin-number-format-meaning-explained) — additional company-type cross-check.

Some non-official references describe `FLC` differently. The UI uses “Financial lease company (public)”; MCA could not be checked because its master-data page returned HTTP 403.

The five-digit CIN industry/activity segment is returned verbatim. It is not translated to an activity name: CINs can reflect different historical National Industrial Classification (NIC) revisions, so applying a current NIC mapping could mislabel an older company. The warnings in the result make that limitation explicit.

Official reference entry points:

- [MCA company and LLP master data](https://www.mca.gov.in/content/mca/global/en/data-and-reports/company-llp-info/company-master-data.html)
- [MCA portal](https://www.mca.gov.in/)
- [MoSPI National Industrial Classification](https://www.mospi.gov.in/classification/national-industrial-classification)

The MoSPI NIC reference supports the warning that activity labels depend on the classification revision; this engine does not assign an unverified label.

The MCA links are references only; this local engine does not perform an existence lookup.

The results UI keeps source line numbers, identifies repeated normalized identifiers, supports an invalid-only filter, and uses expandable per-identifier details.

## Tests

Run the focused engine tests with `npm test`. Run ESLint with `npm run lint` and the Vite production build with `npm run build`.
