import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage } from '../../api/client.js'
import { getTraineeCourses } from '../../api/trainee.js'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import Pagination from '../../components/ui/Pagination.jsx'

const initialResult = { courses: [], page: 1, totalPages: 0, totalCourses: 0 }

const TraineeCoursesPage = () => {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(initialResult)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const loadCourses = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const response = await getTraineeCourses({ search, page, limit: 10 })
      setResult({
        courses: response.data?.data || [],
        page: response.data?.page || page,
        totalPages: response.data?.totalPages || 0,
        totalCourses: response.data?.totalCourses || 0,
      })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [page, search])

  useEffect(() => {
    loadCourses()
  }, [loadCourses])

  const handleSearch = (event) => {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput)
  }

  return (
    <div className="cc-page-stack">
      <PageHeader eyebrow="Trainee learning" title="Discover courses" description="Browse published courses available to you." />
      <form className="cc-course-search" onSubmit={handleSearch} role="search">
        <label className="cc-auth-field" htmlFor="course-search"><span className="cc-type-body-sm cc-auth-label">Search courses</span><input id="course-search" className="cc-text-input cc-auth-input" type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by title or description" maxLength="200" /></label>
        <button className="cc-button-primary cc-course-search-button" type="submit">Search</button>
      </form>
      {result.totalCourses ? <p className="cc-type-caption cc-course-result-count">{result.totalCourses} published {result.totalCourses === 1 ? 'course' : 'courses'}</p> : null}
      {isLoading ? <LoadingState label="Loading published courses…" /> : null}
      {error ? <ErrorState message={error} onRetry={loadCourses} /> : null}
      {!isLoading && !error && !result.courses.length ? <EmptyState title="No courses found" description={search ? 'Try a different search term.' : 'Published courses will appear here when available.'} /> : null}
      {result.courses.length ? (
        <div className="cc-course-grid">
          {result.courses.map((course) => (
            <Card key={course._id} className="cc-course-card">
              <div className="cc-course-card-accent" aria-hidden="true" />
              <div className="cc-course-card-meta"><span className="cc-type-eyebrow cc-page-eyebrow">{course.level || 'Course'}</span>{typeof course.duration === 'number' ? <span className="cc-type-caption cc-public-muted">Duration: {course.duration}</span> : null}</div>
              <h2 className="cc-type-heading-3">{course.title || 'Untitled course'}</h2>
              <p className="cc-type-body-sm">{course.description || 'Course description unavailable.'}</p>
              {course.trainer?.fullName ? <p className="cc-type-caption cc-public-muted">Trainer: {course.trainer.fullName}</p> : null}
              {course.trainingRequirement?.title ? <p className="cc-type-caption cc-public-muted">Requirement: {course.trainingRequirement.title}</p> : null}
              <Link className="cc-button-secondary cc-course-card-link" to={`/trainee/courses/${course._id}`}>View course</Link>
            </Card>
          ))}
        </div>
      ) : null}
      <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
    </div>
  )
}

export default TraineeCoursesPage
