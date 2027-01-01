import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, UserRound } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client.js'
import { getTraineeCourses } from '../../api/trainee.js'
import Card from '../../components/ui/Card.jsx'
import Badge from '../../components/ui/Badge.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import Pagination from '../../components/ui/Pagination.jsx'
import SearchBar from '../../components/ui/SearchBar.jsx'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const initialResult = { courses: [], page: 1, totalPages: 0, totalCourses: 0 }
const levelLabel = (value) => value
  ? value.charAt(0).toUpperCase() + value.slice(1)
  : 'Course'

const TraineeCoursesPage = () => {
  const motionRef = useRef(null)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [level, setLevel] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(initialResult)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const requestSequence = useRef(0)

  const loadCourses = useCallback(async () => {
    const requestId = ++requestSequence.current
    setIsLoading(true)
    setError('')
    try {
      const response = await getTraineeCourses({ search, level: level || undefined, page, limit: 10 })
      if (requestId !== requestSequence.current) return
      setResult({
        courses: response.data?.data || [],
        page: response.data?.page || page,
        totalPages: response.data?.totalPages || 0,
        totalCourses: response.data?.totalCourses || 0,
      })
    } catch (requestError) {
      if (requestId !== requestSequence.current) return
      setError(getApiErrorMessage(requestError))
    } finally {
      if (requestId === requestSequence.current) setIsLoading(false)
    }
  }, [level, page, search])

  useEffect(() => {
    loadCourses()
  }, [loadCourses])

  const handleSearch = (event) => {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  useEffect(() => {
    const nextSearch = searchInput.trim()
    if (nextSearch === search) return undefined
    const timeout = window.setTimeout(() => {
      setPage(1)
      setSearch(nextSearch)
    }, 400)
    return () => window.clearTimeout(timeout)
  }, [search, searchInput])

  const clearSearch = () => {
    setSearchInput('')
    setPage(1)
    setSearch('')
  }

  const changeLevel = (event) => {
    setLevel(event.target.value)
    setPage(1)
  }

  usePageMotion({
    rootRef: motionRef,
    isReady: !isLoading && !error,
    spotlightKey: result.courses.map((course) => course._id).join('|'),
    replayOnReady: false,
  })

  return (
    <div ref={motionRef} className="cc-page-stack cc-trainee-courses-page">
      <PageHeader eyebrow="Trainee learning" title="Discover courses" description="Browse published courses available to you." />
      <div className="cc-trainee-course-search-row">
        <SearchBar id="course-search" label="Search courses" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} onSubmit={handleSearch} onClear={clearSearch} clearable placeholder="Search by title or description" />
        <AdminSelectField id="course-level" label="Level" value={level} onChange={changeLevel} options={[{ value: '', label: 'All levels' }, { value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }]} />
      </div>
      <div className="cc-trainee-course-results">
        {result.totalCourses && !isLoading ? <p className="cc-type-caption cc-course-result-count">{result.totalCourses} published {result.totalCourses === 1 ? 'course' : 'courses'}</p> : null}
        {isLoading ? <LoadingState label="Loading published courses…" /> : null}
        {!isLoading && error ? <ErrorState message={error} onRetry={loadCourses} /> : null}
        {!isLoading && !error && !result.courses.length ? <EmptyState title={search || level ? 'No courses match your filters' : 'No courses found'} description={search || level ? 'Try a different search term or level.' : 'Published courses will appear here when available.'} /> : null}
        {!isLoading && result.courses.length ? (
          <div className="cc-course-grid">
            {result.courses.map((course) => (
              <Card key={course._id} className="cc-course-card cc-page-reveal cc-course-spotlight">
                <div className="cc-course-card-accent" aria-hidden="true" />
                <div className="cc-course-card-meta"><Badge tone="primary">{levelLabel(course.level)}</Badge>{typeof course.duration === 'number' ? <span className="cc-course-card-duration"><Clock size={16} strokeWidth={1.8} aria-hidden="true" /><span>{course.duration} {course.duration === 1 ? 'hour' : 'hours'}</span></span> : null}</div>
                <h2 className="cc-type-heading-3 cc-course-card-title" title={course.title || 'Untitled course'}>{course.title || 'Untitled course'}</h2>
                <p className="cc-type-body-sm cc-course-card-description">{course.description || 'Course description unavailable.'}</p>
                <div className="cc-course-card-footer">
                  <div className="cc-course-card-footer-divider" />
                  <div className="cc-course-card-footer-row">
                    {course.trainer?.fullName ? <p className="cc-type-caption cc-course-card-trainer" title={course.trainer.fullName}><UserRound size={16} strokeWidth={1.8} aria-hidden="true" /><span>{course.trainer.fullName}</span></p> : null}
                    <Link className="cc-button-secondary cc-course-card-link" to={`/trainee/courses/${course._id}`}>View course →</Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : null}
        {!isLoading && !error && result.totalPages > 1 ? <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} /> : null}
      </div>
    </div>
  )
}

export default TraineeCoursesPage
