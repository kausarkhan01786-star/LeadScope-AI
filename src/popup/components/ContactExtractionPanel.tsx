import type {
  ContactField,
  ContactFieldGroup,
  ContactFieldType,
  ContactExtractionResult,
} from '../../contacts/types'

interface ContactExtractionPanelProps {
  result: ContactExtractionResult
  sourceUrl: string | null
  extractedAt: string | null
}

function contactFieldValue<Type extends ContactFieldType>(
  field: ContactField<Type>,
): string {
  if (field.type === 'website' || field.type === 'social-link') {
    return field.normalizedValue ?? field.value
  }
  return field.value
}

function ContactGroup<Type extends ContactFieldType>({
  label,
  group,
}: {
  label: string
  group: ContactFieldGroup<Type>
}) {
  return (
    <div className="contact-group">
      <h4>{label}</h4>
      {group.status === 'not-available' ? (
        <p className="contact-unavailable">Not Available</p>
      ) : (
        <ul className="contact-field-list">
          {group.fields.map((field) => {
            const value = contactFieldValue(field)
            const isUrl = field.type === 'website' || field.type === 'social-link'
            return (
              <li key={`${field.type}:${field.normalizedValue ?? field.value}`}>
                {isUrl ? (
                  <a href={value} target="_blank" rel="noreferrer">
                    {value}
                  </a>
                ) : (
                  <span>{value}</span>
                )}
                <small>
                  Confidence {Math.round(field.confidence * 100)}% · {field.classification}
                </small>
                <small>
                  Evidence: {field.sourceType} · {field.sourceLocation} · {field.evidenceReference}
                </small>
                <small className="contact-source">
                  Source: <a href={field.sourceUrl} target="_blank" rel="noreferrer">
                    {field.sourceUrl}
                  </a>
                </small>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function ContactExtractionPanel({
  result,
  sourceUrl,
  extractedAt,
}: ContactExtractionPanelProps) {
  const isExtracted = result.status === 'extracted'
  const extractionWasAuthorized = result.status === 'extracted'
    || result.status === 'no-contact-data'
  const statusLabel = result.status === 'extracted'
    ? 'EXTRACTED'
    : result.status === 'no-contact-data'
      ? 'NO DETAILS'
      : result.status === 'invalid-source'
        ? 'INVALID SOURCE'
        : 'NOT ENABLED'
  const statusDescription = result.status === 'extracted'
    ? 'Found on this public-looking page; verify independently before relying on these details.'
    : result.status === 'no-contact-data'
      ? 'No supported public business contact details were found.'
      : result.status === 'invalid-source'
        ? 'Source validation failed; no contact details are available.'
        : 'Contact fields were not inspected because this page is not approved.'

  return (
    <section className="contact-panel" aria-labelledby="contact-panel-title">
      <header className="contact-panel-header">
        <div>
          <h3 id="contact-panel-title">Public contact details</h3>
          <p>{statusDescription}</p>
        </div>
        <span className={`contact-panel-status ${isExtracted ? 'is-extracted' : ''}`}>
          {statusLabel}
        </span>
      </header>

      <div className="contact-classification">
        <span>Classification</span>
        <strong>{result.classification}</strong>
        <small>
          {extractionWasAuthorized && result.classificationConfidence > 0
            ? `${Math.round(result.classificationConfidence * 100)}% confidence`
            : 'Confidence unavailable'}
        </small>
      </div>

      <div className="contact-groups">
        <ContactGroup label="Business name" group={result.businessName} />
        <ContactGroup label="Emails" group={result.emails} />
        <ContactGroup label="Phone numbers" group={result.phones} />
        <ContactGroup label="Business website" group={result.websites} />
        <ContactGroup label="Social profiles" group={result.socialLinks} />
      </div>

      <p className="contact-panel-source">
        Scan source: {sourceUrl ?? 'Not Available'}
      </p>
      {extractedAt && (
        <p className="contact-panel-source">Extraction time: {extractedAt}</p>
      )}
      {result.unavailableReason && (
        <p className="contact-unavailable-reason">{result.unavailableReason}</p>
      )}
    </section>
  )
}
