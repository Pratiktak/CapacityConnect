import { Outlet } from 'react-router-dom'
import PublicFooter from './PublicFooter.jsx'
import PublicHeader from './PublicHeader.jsx'

const PublicLayout = () => {
  return (
    <div className="cc-public-layout">
      <PublicHeader />

      <main
        id="main-content"
        className="cc-public-main"
        tabIndex="-1"
      >
        <Outlet />
      </main>

      <PublicFooter />
    </div>
  )
}

export default PublicLayout