import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, ChevronDown, ChevronRight, FileText, Link2, Presentation, Video } from 'lucide-react'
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

const idOf = (value) => value?._id || value?.id || value

const normalizeIds = (values) => (
  Array.isArray(values)
    ? values.map(idOf).filter(Boolean).map(String)
    : []
)

const resourceHref = (resource) => {
  if (resource.resourceType === 'link') return resource.externalUrl || ''
  return resource.fileUrl || ''
}

const resourceIcon = (resourceType) => {
  if (resourceType === 'video') return Video
  if (resourceType === 'presentation') return Presentation
  if (resourceType === 'link') return Link2
  return FileText
}

const resourceTypeLabel = (resourceType) => ({
  pdf: 'PDF',
  presentation: 'Presentation',
  video: 'Video',
  document: 'Document',
  link: 'Link',
}[resourceType] || 'Resource')

const TraineeLearningPage = () => {
  const { courseId } = useParams()
  const motionRef = useRef(null)
  const [course, setCourse] = useState(null)
  const [enrollment, setEnrollment] = useState(null)
  const [modules, setModules] = useState([])
  const [topicsByModule, setTopicsByModule] = useState({})
  const [progress, setProgress] = useState(null)
  const [selectedModuleId, setSelectedModuleId] = useState('')
  const [selectedTopicId, setSelectedTopicId] = useState('')
  const [expandedModuleIds, setExpandedModuleIds] = useState(() => new Set())
  const [isOutlineCollapsed, setIsOutlineCollapsed] = useState(() => typeof window !== 'undefined' && window.innerWidth < 900)
  const [resources, setResources] = useState([])
  const [completedInView, setCompletedInView] = useState(() => new Set())
  const [isLoading, setIsLoading] = useState(true)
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
      setTopicsByModule({})
      setResources([])
      setProgress(null)
      setCompletedInView(new Set())
      setExpandedModuleIds(new Set())

      if (!currentEnrollment || !accessibleStatuses.includes(currentEnrollment.status)) return

      const [modulesResponse, progressResponse] = await Promise.all([getTraineeCourseModules(courseId), getTraineeCourseProgress(courseId)])
      const nextModules = modulesResponse.data?.modules || []
      const nextProgress = progressResponse.data?.data || null
      const topicEntries = await Promise.all(nextModules.map(async (module) => {
        const response = await getTraineeModuleTopics(courseId, module._id)
        return [module._id, response.data?.topics || []]
      }))
      const nextTopicsByModule = Object.fromEntries(topicEntries)
      const firstModule = nextModules[0]
      const firstTopic = firstModule ? nextTopicsByModule[firstModule._id]?.[0] : null

      setModules(nextModules)
      setTopicsByModule(nextTopicsByModule)
      setProgress(nextProgress)
      setCompletedInView(new Set(normalizeIds(nextProgress?.completedTopics)))
      setSelectedModuleId(firstModule?._id || '')
      setSelectedTopicId(firstTopic?._id || '')
      setExpandedModuleIds(firstModule?._id ? new Set([firstModule._id]) : new Set())
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    loadLearning()
  }, [loadLearning])

  usePageMotion({ rootRef: motionRef, isReady: !isLoading && !error && Boolean(course) })

  const allTopics = useMemo(() => modules.flatMap((module) => (
    (topicsByModule[module._id] || []).map((topic) => ({ ...topic, moduleId: module._id }))
  )), [modules, topicsByModule])

  const isTopicComplete = useCallback((topicId) => (
    completedInView.has(String(topicId)) || (progress?.completionPercentage === 100 && allTopics.length > 0)
  ), [allTopics.length, completedInView, progress?.completionPercentage])

  const selectedTopic = useMemo(() => (
    (topicsByModule[selectedModuleId] || []).find((topic) => topic._id === selectedTopicId) || null
  ), [selectedModuleId, selectedTopicId, topicsByModule])

  const selectedTopicIndex = allTopics.findIndex((topic) => topic._id === selectedTopicId)
  const previousTopic = selectedTopicIndex > 0 ? allTopics[selectedTopicIndex - 1] : null
  const nextTopic = selectedTopicIndex >= 0 && selectedTopicIndex < allTopics.length - 1 ? allTopics[selectedTopicIndex + 1] : null

  const loadResources = useCallback(async () => {
    if (!selectedModuleId || !selectedTopicId) {
      setResources([])
      return
    }
    setIsResourcesLoading(true)
    setResourceError('')
    setResources([])
    try {
      const response = await getTraineeTopicResources(courseId, selectedModuleId, selectedTopicId)
      setResources(response.data?.resources || [])
    } catch (requestError) {
      setResourceError(getApiErrorMessage(requestError))
    } finally {
      setIsResourcesLoading(false)
    }
  }, [courseId, selectedModuleId, selectedTopicId])

  useEffect(() => {
    loadResources()
  }, [loadResources])

  const selectTopic = (moduleId, topicId) => {
    setSelectedModuleId(moduleId)
    setSelectedTopicId(topicId)
    setExpandedModuleIds((current) => new Set(current).add(moduleId))
    setTopicError('')
  }

  const toggleModule = (moduleId) => {
    setExpandedModuleIds((current) => {
      const next = new Set(current)
      if (next.has(moduleId)) next.delete(moduleId)
      else next.add(moduleId)
      return next
    })
  }

  const handleComplete = async () => {
    if (!selectedTopic || isTopicComplete(selectedTopic._id) || isCompleting) return
    setIsCompleting(true)
    setTopicError('')
    try {
      await completeTraineeTopic(selectedTopic._id)
      setCompletedInView((current) => new Set(current).add(String(selectedTopic._id)))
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
  if (!enrollment || !accessibleStatuses.includes(enrollment.status)) return <ErrorState message="Learning content is available only after your enrollment is approved." />

  const completionPercentage = Math.min(100, Math.max(0, progress?.completionPercentage ?? 0))
  const completedTopicCount = progress?.completedTopics ?? allTopics.filter((topic) => isTopicComplete(topic._id)).length

  return (
    <div ref={motionRef} className="cc-page-stack cc-learning-player">
      <PageHeader title={course.title || 'Course learning'} description={course.description || 'Work through the published modules and topics.'} breadcrumbs={[{ label: 'Courses', to: '/trainee/courses' }, { label: course.title || 'Course' }]} />
      <Card className="cc-learning-progress-card cc-page-reveal">
        <div className="cc-learning-progress-heading">
          <div><strong className="cc-type-heading-3">Course progress</strong><Badge tone={enrollment.status === 'completed' ? 'success' : 'primary'}>{enrollment.status === 'completed' ? 'Completed' : 'In progress'}</Badge></div>
          <Link className="cc-button-secondary cc-learning-assessments-link" to={`/trainee/courses/${courseId}/assessments`}>Assessments · {progress?.assessmentResults?.length || 0} results</Link>
        </div>
        <div className="cc-learning-progress-track" role="progressbar" aria-valuenow={completionPercentage} aria-valuemin="0" aria-valuemax="100"><span data-motion-progress={completionPercentage} style={{ width: `${completionPercentage}%` }} /></div>
        <p className="cc-type-caption">{completionPercentage}% · {completedTopicCount} of {progress?.totalTopics ?? allTopics.length} topics</p>
      </Card>
      <div className="cc-learning-player-layout">
        <Card className={`cc-learning-outline cc-page-reveal ${isOutlineCollapsed ? 'is-collapsed' : ''}`}>
          <button className="cc-learning-outline-heading" type="button" aria-expanded={!isOutlineCollapsed} onClick={() => setIsOutlineCollapsed((current) => !current)}><span className="cc-type-heading-3">Course content</span>{isOutlineCollapsed ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}</button>
          <div className="cc-learning-outline-body">
            {modules.length ? <div className="cc-learning-module-list">{modules.map((module) => {
              const moduleTopics = topicsByModule[module._id] || []
              const completedCount = moduleTopics.filter((topic) => isTopicComplete(topic._id)).length
              const isExpanded = expandedModuleIds.has(module._id)
              return <section className="cc-learning-module" key={module._id}>
                <button className="cc-learning-module-button" type="button" aria-expanded={isExpanded} onClick={() => toggleModule(module._id)}><span className="cc-learning-module-title"><span>{isExpanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />} {module.order}. {module.title}</span><small>{completedCount}/{moduleTopics.length}</small></span></button>
                {isExpanded ? <div className="cc-learning-topic-list">{moduleTopics.map((topic) => { const complete = isTopicComplete(topic._id); return <button className={`cc-learning-topic-button ${selectedTopicId === topic._id ? 'is-active' : ''}`} type="button" key={topic._id} onClick={() => selectTopic(module._id, topic._id)}><span>{complete ? <Check size={16} strokeWidth={2} aria-label="Completed" /> : <span className="cc-learning-topic-circle" aria-label="Not completed" />}<span>{topic.order}. {topic.title}</span></span>{typeof topic.estimatedDuration === 'number' ? <small>{topic.estimatedDuration} min</small> : null}</button> })}</div> : null}
              </section>
            })}</div> : <EmptyState title="No published modules yet" description="This course does not have learning modules available yet." />}
          </div>
        </Card>
        <Card className="cc-learning-content cc-learning-lesson cc-page-reveal">
          {selectedTopic ? <>
            <div className="cc-learning-content-heading"><div><h2 className="cc-type-heading-2">{selectedTopic.title}</h2>{typeof selectedTopic.estimatedDuration === 'number' ? <span className="cc-type-caption">{selectedTopic.estimatedDuration} minutes</span> : null}</div>{isTopicComplete(selectedTopic._id) ? <Badge tone="success">Completed</Badge> : null}</div>
            {selectedTopic.description ? <p className="cc-type-body-md">{selectedTopic.description}</p> : null}
            {selectedTopic.learningObjectives?.length ? <div className="cc-learning-objectives"><h3 className="cc-type-title">Topic objectives</h3><ul>{selectedTopic.learningObjectives.map((item, index) => <li key={`${item}-${index}`} className="cc-type-body-md"><Check size={17} strokeWidth={2} aria-hidden="true" /><span>{item}</span></li>)}</ul></div> : null}
            <div className="cc-learning-resources"><h3 className="cc-type-heading-3">Resources</h3>{isResourcesLoading ? <LoadingState label="Loading resources…" /> : resourceError ? <ErrorState message={resourceError} onRetry={loadResources} /> : resources.length ? <ul className="cc-learning-resource-list">{resources.map((resource) => { const href = resourceHref(resource); const Icon = resourceIcon(resource.resourceType); return <li key={resource._id} className="cc-learning-resource"><span className="cc-learning-resource-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.8} /></span><div><strong>{resource.title}</strong>{resource.description ? <p className="cc-type-body-sm">{resource.description}</p> : null}<span className="cc-type-caption">{resourceTypeLabel(resource.resourceType)}{formatBytes(resource.fileSize) ? ` · ${formatBytes(resource.fileSize)}` : ''}</span></div>{href ? <a className="cc-button-secondary" href={href} target="_blank" rel="noreferrer">Open</a> : null}</li> })}</ul> : <EmptyState title="No resources for this topic" description="There are no active learning resources available." />}</div>
            <div className="cc-learning-actions"><Button variant="secondary" disabled={!previousTopic} onClick={() => previousTopic && selectTopic(previousTopic.moduleId, previousTopic._id)}>Previous</Button>{!isTopicComplete(selectedTopic._id) ? <Button disabled={isCompleting} onClick={handleComplete}>{isCompleting ? 'Saving…' : 'Mark topic complete'}</Button> : <span className="cc-learning-footer-spacer" aria-hidden="true" />}{nextTopic ? <Button variant="secondary" onClick={() => selectTopic(nextTopic.moduleId, nextTopic._id)}>Next</Button> : <Button variant="secondary" disabled>Next</Button>}</div>
            {topicError ? <p className="cc-form-feedback-error" role="alert">{topicError}</p> : null}
          </> : <EmptyState title="Select a topic" description="Choose a published topic from Course content to start learning." />}
        </Card>
      </div>
      <Link className="cc-auth-link cc-course-back-link" to={`/trainee/courses/${courseId}`}>Back to course details</Link>
    </div>
  )
}

export default TraineeLearningPage
