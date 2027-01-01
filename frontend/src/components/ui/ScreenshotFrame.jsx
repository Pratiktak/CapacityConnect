import { useState } from 'react'

const ScreenshotFrame = ({ src, alt, label }) => {
  const [failed, setFailed] = useState(false)

  return (
    <div className="cc-public-screenshot-frame">
      <div className="cc-public-screenshot-bar" aria-hidden="true">
        <span /><span /><span />
      </div>
      <div className="cc-public-screenshot-content">
        {failed ? (
          <div className="cc-public-screenshot-placeholder" role="img" aria-label={`${label} placeholder`}>
            <span className="cc-type-caption">{label}</span>
          </div>
        ) : (
          <img
            className="cc-public-screenshot-image"
            src={src}
            alt={alt}
            loading="lazy"
            onError={() => setFailed(true)}
          />
        )}
      </div>
    </div>
  )
}

export default ScreenshotFrame
