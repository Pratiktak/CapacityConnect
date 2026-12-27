import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  completeTraineeTopic,
  getMyEnrollments,
  getTraineeCourse,
  getTraineeCourseModules,
  getTraineeCourseProgress,
  getTraineeModuleTopics,
  getTraineeTopicResources,
} from '../../api/trainee.js'
import { getApiErrorMessage } from '../../api/client.js'
import Badge from '../../components/ui/Badge.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const accessibleStatuses = ['enrolled', 'completed']

const formatBytes = (value) => {
  if (!Number.isFinite(value) || value <= 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1)
  return `${(value / (1024 ** index)).toFixed(index ? 1 : 0)} ${units[index]}`
}

const resourceHref = (resource) => {
  if (resource.resourceType === 'link') return resource.externalUrl || ''
  return resource.fileUrl || ''
}

const TraineeLearningPage = () => {
  const { courseId } = useParams()
  const motionRef = useRef(null)
  const [course, setCourse] = useState(null)
  const [enrollment, setEnrollment] = useState(null)
  const [modules, setModules] = useState([])
  const [topics, setTopics] = useState([])
  const [progress, setProgress] = useState(null)
  const [selectedModuleId, setSelectedModuleId] = useState('')
  const [selectedTopicId, setSelectedTopicId] = useState('')
  const [resources, setResources] = useState([])
  const [completedInView, setCompletedInView] = useState(() => new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [isTopicsLoading, setIsTopicsLoading] = useState(false)
  const [isResourcesLoading, setIsResourcesLoading] = useState(false)
  const [isCompleting, setIsCompleting] = useState(false)
  const [error, setError] = useState('')
  const [topicError, setTopicError] = useState('')
  const [resourceError, setResourceError] = useState('')

  const loadLearning = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const [courseResponse, enrollmentsResponse] = await Promise.all([getTraineeCourse(courseId), getMyEnrollments()])
      const currentCourse = courseResponse.data?.data || null
      const currentEnrollment = (enrollmentsResponse.data?.enrollments || []).find((item) => item.course?._id === courseId || item.course === courseId)
      setCourse(currentCourse)
      setEnrollment(currentEnrollment || null)
      setSelectedModuleId('')
      setSelectedTopicId('')
      setTopics([])
      setResources([])
      setCompletedInView(new Set())
      if (!currentEnrollment || !accessibleStatuses.includes(currentEnrollment.status)) return

      const [modulesResponse, progressResponse] = await Promise.all([getTraineeCourseModules(courseId), getTraineeCourseProgress(courseId)])
      const nextModules = modulesResponse.data?.modules || []
      setModules(nextModules)
      setProgress(progressResponse.data?.data || null)
      setSelectedModuleId((current) => current || nextModules[0]?._id || '')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    loadLearning()
  }, [loadLearning])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course), progressUpdateKey: progress?.completionPercentage ?? 0 })

  const loadTopics = useCallback(async () => {
    if (!selectedModuleId || !enrollment || !accessibleStatuses.includes(enrollment.status)) return
    setIsTopicsLoading(true)
    setTopicError('')
    setTopics([])
    setSelectedTopicId('')
    try {
      const response = await getTraineeModuleTopics(courseId, selectedModuleId)
      const nextTopics = response.data?.topics || []
      setTopics(nextTopics)
      setSelectedTopicId(nextTopics[0]?._id || '')
    } catch (requestError) {
      setTopicError(getApiErrorMessage(requestError))
    } finally {
      setIsTopicsLoading(false)
    }
  }, [courseId, enrollment, selectedModuleId])

  useEffect(() => {
    loadTopics()
  }, [loadTopics])

  const selectedTopic = useMemo(() => topics.find((topic) => topic._id === selectedTopicId) || null, [selectedTopicId, topics])

  const loadResources = useCallback(async () => {
    if (!selectedModuleId || !selectedTopicId) {
      setResources([])
      return
    }
    setIsResourcesLoading(true)
    setResourceError('')
    try {
      const response = await getTraineeTopicResources(courseId, selectedModuleId, selectedTopicId)
      setResources(response.data?.resources || [])
    } catch (requestError) {
      setResourceError(getApiErrorMessage(requestError))
      setResources([])
    } finally {
      setIsResourcesLoading(false)
    }
  }, [courseId, selectedModuleId, selectedTopicId])

  useEffect(() => {
    loadResources()
  }, [loadResources])

  const topicIndex = topics.findIndex((topic) => topic._id === selectedTopicId)
  const previousTopic = topicIndex > 0 ? topics[topicIndex - 1] : null
  const nextTopic = topicIndex >= 0 && topicIndex < topics.length - 1 ? topics[topicIndex + 1] : null

  const handleComplete = async () => {
    if (!selectedTopic || completedInView.has(selectedTopic._id) || isCompleting) return
    setIsCompleting(true)
    setTopicError('')
    try {
      await completeTraineeTopic(selectedTopic._id)
      setCompletedInView((current) => new Set(current).add(selectedTopic._id))
      const progressResponse = await getTraineeCourseProgress(courseId)
      setProgress(progressResponse.data?.data || null)
    } catch (requestError) {
      setTopicError(getApiErrorMessage(requestError))
    } finally {
      setIsCompleting(false)
    }
  }

  if (isLoading) return <LoadingState label="Loading learning space…" />
  if (error) return <ErrorState message={error} onRetry={loadLearning} />
  if (!course) return <ErrorState message="This course is unavailable or is no longer published." />
  if (!enrollment || !accessibleStatuses.includes(enrollment.status)) {
    return <ErrorState message="Learning content is available only after your enrollment is approved." />
  }

  return (
    <div ref={motionRef} className="cc-page-stack">
      <PageHeader eyebrow="Learning" title={course.title || 'Course learning'} description={course.description || 'Work through the published modules and topics.'} breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course' }, { label: 'Learning' }]} />
      <Card className="cc-learning-progress-card cc-page-reveal">
        <div className="cc-learning-progress-heading"><div><span className="cc-type-caption">Course progress</span><strong className="cc-type-heading-3">{progress?.completionPercentage ?? 0}% complete</strong></div><Badge tone={enrollment.status === 'completed' ? 'success' : 'primary'}>{enrollment.status === 'completed' ? 'Completed' : 'In progress'}</Badge></div>
        <div className="cc-learning-progress-track" role="progressbar" aria-valuenow={progress?.completionPercentage ?? 0} aria-valuemin="0" aria-valuemax="100"><span data-motion-progress={Math.min(100, Math.max(0, progress?.completionPercentage ?? 0))} style={{ width: `${Math.min(100, Math.max(0, progress?.completionPercentage ?? 0))}%` }} /></div>
        <p className="cc-type-caption">{progress?.completedTopics ?? 0} of {progress?.totalTopics ?? 0} published topics completed</p>
        <div className="cc-learning-progress-actions"><Link className="cc-button-secondary" to={`/trainee/courses/${courseId}/assessments`}>View assessments</Link>{progress?.assessmentResults?.length ? <span className="cc-type-caption">{progress.assessmentResults.length} assessment result{progress.assessmentResults.length === 1 ? '' : 's'} available</span> : null}</div>
      </Card>
      <div className="cc-learning-layout">
        <Card className="cc-learning-modules cc-page-reveal">
          <h2 className="cc-type-heading-3">Modules</h2>
          {modules.length ? <nav aria-label="Course modules"><ol className="cc-learning-module-list">{modules.map((module) => <li key={module._id}><button className={`cc-learning-module-button ${selectedModuleId === module._id ? 'is-active' : ''}`} type="button" onClick={() => setSelectedModuleId(module._id)}><span>{module.order}. {module.title}</span>{module.description ? <small>{module.description}</small> : null}</button></li>)}</ol></nav> : <EmptyState title="No published modules yet" description="This course does not have learning modules available yet." />}
        </Card>
        <Card className="cc-learning-topics cc-page-reveal">
          <h2 className="cc-type-heading-3">Topics</h2>
          {isTopicsLoading ? <LoadingState label="Loading topics…" /> : topicError && !topics.length ? <ErrorState message={topicError} onRetry={loadTopics} /> : topics.length ? <div className="cc-learning-topic-list">{topics.map((topic) => { const isComplete = completedInView.has(topic._id); return <button className={`cc-learning-topic-button ${selectedTopicId === topic._id ? 'is-active' : ''}`} type="button" key={topic._id} onClick={() => setSelectedTopicId(topic._id)}><span>{isComplete ? '✓' : '○'} {topic.order}. {topic.title}</span>{typeof topic.estimatedDuration === 'number' ? <small>{topic.estimatedDuration} min</small> : null}</button> })}</div> : <EmptyState title="No published topics yet" description="Select another module or check back when content is available." />}
        </Card>
      </div>
      <Card className="cc-learning-content cc-page-reveal">
        {selectedTopic ? <><div className="cc-learning-content-heading"><div><span className="cc-type-eyebrow cc-page-eyebrow">Topic {selectedTopic.order}</span><h2 className="cc-type-heading-2">{selectedTopic.title}</h2></div>{completedInView.has(selectedTopic._id) ? <Badge tone="success">Completed</Badge> : null}</div>{selectedTopic.description ? <p className="cc-type-body-md">{selectedTopic.description}</p> : null}{selectedTopic.learningObjectives?.length ? <div className="cc-learning-objectives"><h3 className="cc-type-title">Learning objectives</h3><ul>{selectedTopic.learningObjectives.map((item, index) => <li key={`${item}-${index}`} className="cc-type-body-md">{item}</li>)}</ul></div> : null}<div className="cc-learning-resources"><h3 className="cc-type-heading-3">Resources</h3>{isResourcesLoading ? <LoadingState label="Loading resources…" /> : resourceError ? <ErrorState message={resourceError} onRetry={loadResources} /> : resources.length ? <ul className="cc-learning-resource-list">{resources.map((resource) => { const href = resourceHref(resource); return <li key={resource._id} className="cc-learning-resource"><div><strong>{resource.title}</strong>{resource.description ? <p className="cc-type-caption">{resource.description}</p> : null}<span className="cc-type-caption">{resource.resourceType}{formatBytes(resource.fileSize) ? ` · ${formatBytes(resource.fileSize)}` : ''}{resource.fileName ? ` · ${resource.fileName}` : ''}</span></div>{href ? <a className="cc-button-secondary" href={href} target="_blank" rel="noreferrer">{resource.resourceType === 'link' ? 'Open link' : 'Open resource'}</a> : null}</li> })}</ul> : <EmptyState title="No resources for this topic" description="There are no active learning resources available." />}</div><div className="cc-learning-actions">{previousTopic ? <Button variant="secondary" onClick={() => setSelectedTopicId(previousTopic._id)}>Previous topic</Button> : <span />}{!completedInView.has(selectedTopic._id) ? <Button disabled={isCompleting} onClick={handleComplete}>{isCompleting ? 'Saving…' : 'Mark topic complete'}</Button> : <Badge tone="success">Completion saved</Badge>}{nextTopic ? <Button variant="secondary" onClick={() => setSelectedTopicId(nextTopic._id)}>Next topic</Button> : <span />}</div>{topicError ? <p className="cc-form-feedback-error" role="alert">{topicError}</p> : null}</> : <EmptyState title="Select a topic" description="Choose a published topic to start learning." />}
      </Card>
      <Link className="cc-auth-link cc-course-back-link" to={`/trainee/courses/${courseId}`}>Back to course details</Link>
    </div>
  )
}

export default TraineeLearningPage
