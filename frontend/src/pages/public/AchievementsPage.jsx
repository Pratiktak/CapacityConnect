import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getPublicAchievements } from '../../api/achievements.js'
import Badge from '../../components/ui/Badge.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import Pagination from '../../components/ui/Pagination.jsx'

const formatDate = (value) => {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
}

const AchievementsPage = () => {
  const [result, setResult] = useState({ data: [], page: 1, totalPages: 0, count: 0 })
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAchievements = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await getPublicAchievements({ page, limit: 9 })
      setResult({
        data: response.data?.data || [],
        page: response.data?.page || page,
        totalPages: response.data?.totalPages || 0,
        count: response.data?.count || 0,
      })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [page])

  useEffect(() => {
    loadAchievements()
  }, [loadAchievements])

  return (
    <section className="cc-public-section cc-public-achievements-page" aria-labelledby="achievements-page-title">
      <div className="cc-public-container">
        <PageHeader
          eyebrow="Recognition"
          title="Public achievements"
          titleId="achievements-page-title"
          description="Explore published achievements from the Capacity Connect platform."
          breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Achievements' }]}
        />
        <div className="cc-public-page-content">
          {isLoading ? <LoadingState label="Loading achievements…" /> : null}
          {error ? <ErrorState message={error} onRetry={loadAchievements} /> : null}
          {!isLoading && !error && !result.data.length ? <EmptyState title="No public achievements yet" description="Published achievements will appear here when available." /> : null}
          {result.data.length ? (
            <>
              <div className="cc-public-card-grid">
                {result.data.map((achievement) => (
                  <Card key={achievement._id} className="cc-public-achievement-card">
                    {achievement.imageUrl ? <img src={achievement.imageUrl} alt={achievement.title || 'Achievement'} className="cc-public-achievement-image" /> : <div className="cc-public-image-placeholder" aria-hidden="true" />}
                    <div className="cc-public-achievement-meta"><Badge>Published</Badge><span className="cc-type-caption cc-public-muted">{formatDate(achievement.createdAt)}</span></div>
                    <h2 className="cc-type-heading-3">{achievement.title || 'Achievement'}</h2>
                    <p className="cc-type-body-sm">{achievement.description || 'Achievement details will be available soon.'}</p>
                  </Card>
                ))}
              </div>
              <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
              <p className="cc-type-caption cc-public-result-count">{result.count} published {result.count === 1 ? 'achievement' : 'achievements'}</p>
            </>
          ) : null}
        </div>
        <Link className="cc-auth-link cc-public-back-link" to="/">Back to home</Link>
      </div>
    </section>
  )
}

export default AchievementsPage
