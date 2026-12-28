import ErrorState from '../ui/ErrorState.jsx'
import LoadingState from '../ui/LoadingState.jsx'
import PageHeader from '../ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'
import { useRef } from 'react'
import { AdminPageMotionProvider } from './AdminPageMotionContext.jsx'

const AdminPageShell = ({ title, description, actions, loading, loadingLabel, error, onRetry, motionReady, countFormatter, spotlightKey, children }) => {
  const motionRef = useRef(null)

  usePageMotion({
    rootRef: motionRef,
    isReady: motionReady ?? (!loading && !error),
    replayOnReady: false,
    countFormatter,
    spotlightKey,
  })

  return <AdminPageMotionProvider value>
    <div ref={motionRef} className="cc-page-stack cc-admin-page">
      <PageHeader title={title} description={description} actions={actions} />
      {loading ? <LoadingState label={loadingLabel || `Loading ${title.toLowerCase()}…`} /> : null}
      {error ? <ErrorState message={error} onRetry={onRetry} /> : null}
      {!loading && !error ? <div className="cc-admin-page-content">{children}</div> : null}
    </div>
  </AdminPageMotionProvider>
}

export default AdminPageShell
