import Breadcrumbs from './Breadcrumbs.jsx'

const PageHeader = ({ eyebrow, title, description, actions, breadcrumbs, titleId, className = '' }) => {
  const headerClassName = className.split(/\s+/).filter((classToken) => classToken && classToken !== 'cc-page-reveal').join(' ')

  return (
    <header className={`cc-page-header ${headerClassName}`.trim()}>
      {breadcrumbs?.length ? <Breadcrumbs items={breadcrumbs} /> : null}
      <div className="cc-page-header-row">
        <div>
          {eyebrow ? <p className="cc-type-eyebrow cc-page-eyebrow">{eyebrow}</p> : null}
          <h1 id={titleId} className="cc-type-heading-2 cc-page-title">{title}</h1>
          {description ? <p className="cc-type-body-md cc-page-description">{description}</p> : null}
        </div>
        {actions ? <div className="cc-page-actions">{actions}</div> : null}
      </div>
    </header>
  )
}

export default PageHeader
