import { Link } from 'react-router-dom'

const Logo = ({
  to,
  size = 32,
  showWordmark = true,
  className = '',
  wordmarkClassName = '',
  onClick,
  ariaLabel,
}) => {
  const content = <>
    <img
      src="/favicon.svg"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
    />
    {showWordmark ? <span className={wordmarkClassName}>Capacity Connect</span> : null}
  </>

  if (to) {
    return <Link className={className} to={to} onClick={onClick} aria-label={ariaLabel}>{content}</Link>
  }

  return <span className={className}>{content}</span>
}

export default Logo
