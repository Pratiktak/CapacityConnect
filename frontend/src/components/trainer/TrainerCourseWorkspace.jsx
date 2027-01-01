import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, ArrowDown, ArrowUp, ChevronDown, ChevronLeft, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { getApiErrorMessage } from '../../api/client.js'
import {
  archiveTrainerAssessmentByCoursePath,
  archiveTrainerResource,
  createTrainerModule,
  createTrainerTopic,
  deleteTrainerAssessmentByCoursePath,
  deleteTrainerModuleByCoursePath,
  deleteTrainerResourceByCoursePath,
  deleteTrainerTopicByCoursePath,
  getTrainerAssessmentAttempts,
  getTrainerAssessments,
  getTrainerProgress,
  getTrainerResources,
  getTrainerTopics,
  publishTrainerAssessment,
  publishTrainerModule,
  publishTrainerTopic,
  reorderTrainerModuleByCoursePath,
  reorderTrainerTopicByCoursePath,
  unpublishTrainerAssessmentByCoursePath,
  unpublishTrainerModuleByCoursePath,
  unpublishTrainerTopicByCoursePath,
  updateTrainerModuleByCoursePath,
  updateTrainerResourceByCoursePath,
  updateTrainerTopicByCoursePath,
  uploadTrainerResource,
} from '../../api/trainer.js'
import AdminSelectField from '../admin/AdminSelectField.jsx'
import Badge from '../ui/Badge.jsx'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import EmptyState from '../ui/EmptyState.jsx'
import FormFeedback from '../auth/FormFeedback.jsx'

const idOf = (value) => value?._id || value?.id || value
const listOf = (response) => response?.data?.data || response?.data || []
const statusTone = (value) => ({
  published: 'success',
  active: 'success',
  draft: 'muted',
  archived: 'muted',
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
}[String(value || '').toLowerCase()] || 'default')
const ContentStatus = ({ value }) => <Badge tone={statusTone(value)}>{value || '—'}</Badge>
const nextFreeOrder = (rows) => {
  const used = new Set(rows.map((row) => Number(row.order)).filter((order) => Number.isInteger(order) && order > 0))
  let order = 1
  while (used.has(order)) order += 1
  return order
}
const fileAccept = '.pdf,.ppt,.pptx,.doc,.docx,.mp4,.mpeg,.mpg,.mov'
const fileLimitDescription = 'PDF, PPT/PPTX, DOC/DOCX, MP4, MPEG, or MOV. Maximum 50 MB; server configuration may set a lower limit.'
const restrictedCourseStatuses = ['submitted', 'approved', 'archived']

const CourseWorkspace = ({ courseId, course, modules: initialModules, actionId, onAction }) => {
  const [modules, setModules] = useState(initialModules)
  const [topicsByModule, setTopicsByModule] = useState({})
  const [resourcesByTopic, setResourcesByTopic] = useState({})
  const [assessments, setAssessments] = useState([])
  const [progressRows, setProgressRows] = useState([])
  const [attemptCounts, setAttemptCounts] = useState({})
  const [attemptCountErrors, setAttemptCountErrors] = useState({})
  const [progressReady, setProgressReady] = useState(false)
  const [assessmentsReady, setAssessmentsReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadErrors, setLoadErrors] = useState({})
  const [errors, setErrors] = useState({})
  const [openModules, setOpenModules] = useState(new Set())
  const [openTopics, setOpenTopics] = useState(new Set())
  const [openResources, setOpenResources] = useState(new Set())
  const [moduleCreateOpen, setModuleCreateOpen] = useState(false)
  const [moduleCreateForm, setModuleCreateForm] = useState({ title: '', description: '', order: String(nextFreeOrder(initialModules)) })
  const [moduleEditForms, setModuleEditForms] = useState({})
  const [topicCreateOpen, setTopicCreateOpen] = useState({})
  const [topicCreateForms, setTopicCreateForms] = useState({})
  const [topicEditForms, setTopicEditForms] = useState({})
  const [resourceCreateOpen, setResourceCreateOpen] = useState({})
  const [resourceCreateForms, setResourceCreateForms] = useState({})
  const [resourceEditForms, setResourceEditForms] = useState({})
  const [resourceUploadProgress, setResourceUploadProgress] = useState({})
  const [destructiveTarget, setDestructiveTarget] = useState(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [activeFormKey, setActiveFormKey] = useState('')
  const [activeFormBaseline, setActiveFormBaseline] = useState('')
  const [discardFormOpen, setDiscardFormOpen] = useState(false)
  const pendingFormActionRef = useRef(null)

  const allTopicIds = useMemo(
    () => Object.values(topicsByModule).flat().map((topic) => String(idOf(topic))),
    [topicsByModule],
  )
  const allResourceGroupIds = useMemo(
    () => Object.keys(resourcesByTopic),
    [resourcesByTopic],
  )
  const allExpanded = modules.length > 0 &&
    modules.every((module) => openModules.has(String(idOf(module)))) &&
    allTopicIds.every((id) => openTopics.has(id)) &&
    allResourceGroupIds.every((id) => openResources.has(id))
  const anyExpanded = openModules.size > 0 || openTopics.size > 0 || openResources.size > 0

  useEffect(() => {
    let cancelled = false
    const loadContent = async () => {
      setLoading(true)
      setProgressReady(false)
      setAssessmentsReady(false)
      setAttemptCounts({})
      setAttemptCountErrors({})
      const nextLoadErrors = {}
      const topicResults = await Promise.all(initialModules.map(async (module) => {
        const moduleId = String(idOf(module))
        try {
          return [moduleId, listOf(await getTrainerTopics(moduleId))]
        } catch (error) {
          nextLoadErrors[`topics:${moduleId}`] = getApiErrorMessage(error)
          return [moduleId, []]
        }
      }))
      const nextTopics = Object.fromEntries(topicResults)
      const topicEntries = Object.entries(nextTopics).flatMap(([moduleId, topics]) => (
        topics.map((topic) => [String(idOf(topic)), moduleId, topic])
      ))
      const [assessmentResult, progressResult, resourceResults] = await Promise.all([
        getTrainerAssessments(courseId).then((response) => ({ rows: listOf(response) })).catch((error) => {
          nextLoadErrors.assessments = getApiErrorMessage(error)
          return { rows: [] }
        }),
        loadAllProgress(courseId).catch((error) => {
          nextLoadErrors.progress = getApiErrorMessage(error)
          return []
        }),
        Promise.all(topicEntries.map(async ([topicId]) => {
          try {
            return [topicId, listOf(await getTrainerResources(topicId))]
          } catch (error) {
            nextLoadErrors[`resources:${topicId}`] = getApiErrorMessage(error)
            return [topicId, []]
          }
        })),
      ])
      if (cancelled) return
      const nextResources = Object.fromEntries(resourceResults)
      setTopicsByModule(nextTopics)
      setResourcesByTopic(nextResources)
      setAssessments(assessmentResult.rows)
      setProgressRows(progressResult)
      setLoadErrors(nextLoadErrors)
      setProgressReady(!nextLoadErrors.progress)
      setAssessmentsReady(!nextLoadErrors.assessments)
      setLoading(false)

      const countResults = await Promise.all(assessmentResult.rows.map(async (assessment) => {
        const assessmentId = String(idOf(assessment))
        try {
          const response = await getTrainerAssessmentAttempts(courseId, assessmentId, { page: 1, limit: 1 })
          return [assessmentId, Number(response.data?.count ?? 0), '']
        } catch (error) {
          return [assessmentId, null, getApiErrorMessage(error)]
        }
      }))
      if (cancelled) return
      setAttemptCounts(Object.fromEntries(countResults.map(([id, count]) => [id, count])))
      setAttemptCountErrors(Object.fromEntries(countResults.filter(([, , error]) => error).map(([id, , error]) => [id, error])))
    }
    loadContent()
    return () => { cancelled = true }
  }, [courseId, initialModules])

  const setError = (scope, message) => {
    setErrors((current) => ({ ...current, [scope]: message }))
  }
  const getActiveFormValues = (key) => {
    if (key === 'module-create') return moduleCreateForm
    const separator = key.indexOf(':')
    if (separator < 0) return null
    const kind = key.slice(0, separator)
    const id = key.slice(separator + 1)
    if (kind === 'module-edit') return moduleEditForms[id]
    if (kind === 'topic-create') return topicCreateForms[id]
    if (kind === 'topic-edit') return topicEditForms[id]
    if (kind === 'resource-create') return resourceCreateForms[id]
    if (kind === 'resource-edit') return resourceEditForms[id]
    return null
  }
  const activeFormDirty = Boolean(activeFormKey) &&
    JSON.stringify(getActiveFormValues(activeFormKey)) !== activeFormBaseline
  const finishActiveForm = (key) => {
    if (activeFormKey !== key) return
    setActiveFormKey('')
    setActiveFormBaseline('')
  }
  const requestFormAction = (action) => {
    if (activeFormKey && activeFormDirty) {
      pendingFormActionRef.current = action
      setDiscardFormOpen(true)
      return
    }
    action()
  }
  const openForm = (key, values, open, focusId) => {
    requestFormAction(() => {
      setActiveFormKey(key)
      setActiveFormBaseline(JSON.stringify(values))
      open()
      window.requestAnimationFrame(() => document.getElementById(focusId)?.focus())
    })
  }
  const closeForm = (key, close) => {
    requestFormAction(() => {
      close()
      finishActiveForm(key)
    })
  }
  const confirmDiscardForm = () => {
    const action = pendingFormActionRef.current
    pendingFormActionRef.current = null
    setDiscardFormOpen(false)
    action?.()
  }
  const cancelDiscardForm = () => {
    pendingFormActionRef.current = null
    setDiscardFormOpen(false)
  }
  const execute = (scope, actionId, operation) => {
    setError(scope, '')
    return onAction(actionId, async () => {
      try {
        return await operation()
      } catch (error) {
        setError(
          scope,
          scope.startsWith('resource-create:') && error?.status === 429
            ? 'Uploads are being rate limited. Please wait a moment, then try again.'
            : getApiErrorMessage(error),
        )
        throw error
      }
    })
  }
  const toggleSet = (setter, key) => setter((current) => {
    const next = new Set(current)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })
  const topicsFor = (moduleId) => topicsByModule[String(moduleId)] || []
  const resourcesFor = (topicId) => resourcesByTopic[String(topicId)] || []
  const progressContains = (field, id) => progressRows.some((row) => (
    row.progress?.[field]?.some((item) => String(idOf(item)) === String(id))
  ))
  const moduleAttemptChecksComplete = (module) => assessments
    .filter((assessment) => String(idOf(assessment.module)) === String(idOf(module)))
    .every((assessment) => assessmentsReady &&
      attemptCounts[String(idOf(assessment))] !== undefined &&
      !attemptCountErrors[String(idOf(assessment))]
    ) && assessmentsReady
  const topicAttemptChecksComplete = (topic) => assessments
    .filter((assessment) => String(idOf(assessment.module)) === String(idOf(topic.module)))
    .every((assessment) => assessmentsReady &&
      attemptCounts[String(idOf(assessment))] !== undefined &&
      !attemptCountErrors[String(idOf(assessment))]
    ) && assessmentsReady
  const moduleHasProgressOrAttempts = (module) => {
    const moduleId = String(idOf(module))
    const topicIds = topicsFor(moduleId).map((topic) => String(idOf(topic)))
    const progressExists = progressContains('completedModules', moduleId) ||
      topicIds.some((topicId) => progressContains('completedTopics', topicId))
    const attemptsExist = assessments.some((assessment) => (
      String(idOf(assessment.module)) === moduleId && attemptCounts[String(idOf(assessment))] > 0
    ))
    return progressExists || attemptsExist
  }
  const topicHasProgressOrAttempts = (topic) => {
    const topicId = String(idOf(topic))
    const moduleId = String(idOf(topic.module))
    return progressContains('completedTopics', topicId) || assessments.some((assessment) => (
      String(idOf(assessment.module)) === moduleId && attemptCounts[String(idOf(assessment))] > 0
    ))
  }
  const resourceHasProgress = (topic) => progressContains('completedTopics', idOf(topic))
  const progressAvailable = progressReady && !loadErrors.progress
  const courseIsArchived = course.status === 'archived'
  const courseIsMutable = !restrictedCourseStatuses.includes(course.status)
  const canCreateCourseContent = !courseIsArchived

  const expandAll = () => {
    setOpenModules(new Set(modules.map((module) => String(idOf(module)))))
    setOpenTopics(new Set(allTopicIds))
    setOpenResources(new Set(allResourceGroupIds))
  }
  const collapseAll = () => {
    setOpenModules(new Set())
    setOpenTopics(new Set())
    setOpenResources(new Set())
  }
  const reorderModule = async (moduleId, direction) => {
    const index = modules.findIndex((module) => String(idOf(module)) === moduleId)
    const neighborIndex = index + direction
    if (index < 0 || neighborIndex < 0 || neighborIndex >= modules.length) return
    const previous = modules
    const moved = modules[index]
    const neighbor = modules[neighborIndex]
    const movedOrder = moved.order
    const neighborOrder = neighbor.order
    setModules((current) => current.map((module) => {
      if (String(idOf(module)) === moduleId) return { ...module, order: neighborOrder }
      if (String(idOf(module)) === String(idOf(neighbor))) return { ...module, order: movedOrder }
      return module
    }).sort((left, right) => left.order - right.order))
    await execute(`module:${moduleId}`, `module-reorder:${moduleId}`, async () => {
      try {
        await reorderTrainerModuleByCoursePath(moduleId, neighborOrder)
      } catch (error) {
        setModules(previous)
        throw error
      }
    })
  }
  const reorderTopic = async (moduleId, topicId, direction) => {
    const topics = topicsFor(moduleId)
    const index = topics.findIndex((topic) => String(idOf(topic)) === topicId)
    const neighborIndex = index + direction
    if (index < 0 || neighborIndex < 0 || neighborIndex >= topics.length) return
    const previous = topics
    const moved = topics[index]
    const neighbor = topics[neighborIndex]
    const movedOrder = moved.order
    const neighborOrder = neighbor.order
    setTopicsByModule((current) => ({
      ...current,
      [moduleId]: (current[moduleId] || []).map((topic) => {
        if (String(idOf(topic)) === topicId) return { ...topic, order: neighborOrder }
        if (String(idOf(topic)) === String(idOf(neighbor))) return { ...topic, order: movedOrder }
        return topic
      }).sort((left, right) => left.order - right.order),
    }))
    await execute(`topic:${topicId}`, `topic-reorder:${topicId}`, async () => {
      try {
        await reorderTrainerTopicByCoursePath(topicId, neighborOrder)
      } catch (error) {
        setTopicsByModule((current) => ({ ...current, [moduleId]: previous }))
        throw error
      }
    })
  }

  const openModuleCreate = () => {
    const form = { title: '', description: '', order: String(nextFreeOrder(modules)) }
    openForm('module-create', form, () => {
      setModuleCreateForm(form)
      setError('module-create', '')
      setModuleCreateOpen(true)
    }, 'trainer-module-create-title')
  }
  const cancelModuleCreate = () => {
    setModuleCreateOpen(false)
    setModuleCreateForm({ title: '', description: '', order: String(nextFreeOrder(modules)) })
    setError('module-create', '')
    finishActiveForm('module-create')
  }
  const openModuleEdit = (module) => {
    const moduleId = String(idOf(module))
    const form = { title: module.title || '', description: module.description || '' }
    openForm(`module-edit:${moduleId}`, form, () => {
      setModuleEditForms((current) => ({ ...current, [moduleId]: form }))
      setOpenModules((current) => new Set(current).add(moduleId))
      setError(`module-edit:${moduleId}`, '')
    }, `module-edit-title-${moduleId}`)
  }
  const closeModuleEdit = (moduleId) => {
    setModuleEditForms((current) => {
      const next = { ...current }
      delete next[moduleId]
      return next
    })
    setError(`module-edit:${moduleId}`, '')
    finishActiveForm(`module-edit:${moduleId}`)
  }
  const submitModuleCreate = async (event) => {
    event.preventDefault()
    if (moduleCreateForm.title.trim().length < 3 || moduleCreateForm.title.trim().length > 150) {
      setError('module-create', 'Module title must be 3–150 characters.')
      return
    }
    if (moduleCreateForm.description.trim().length > 2000) {
      setError('module-create', 'Description cannot exceed 2000 characters.')
      return
    }
    if (!/^\d+$/.test(moduleCreateForm.order) || Number(moduleCreateForm.order) < 1) {
      setError('module-create', 'Order must be a positive whole number.')
      return
    }
    await execute('module-create', `module-create:${courseId}`, async () => {
      const response = await createTrainerModule(courseId, {
        title: moduleCreateForm.title.trim(),
        description: moduleCreateForm.description.trim(),
        order: Number(moduleCreateForm.order),
      })
      const created = response.data?.data
      if (!created?._id) throw new Error('The new module was not returned by the server.')
      setModules((current) => [...current, created].sort((left, right) => left.order - right.order))
      setTopicsByModule((current) => ({ ...current, [String(idOf(created))]: [] }))
      setOpenModules((current) => new Set(current).add(String(idOf(created))))
      setModuleCreateOpen(false)
      setModuleCreateForm({ title: '', description: '', order: String(nextFreeOrder([...modules, created])) })
      finishActiveForm('module-create')
    })
  }

  const openTopicCreate = (module) => {
    const moduleId = String(idOf(module))
    const form = { title: '', description: '', order: String(nextFreeOrder(topicsFor(moduleId))), estimatedDuration: '' }
    openForm(`topic-create:${moduleId}`, form, () => {
      setTopicCreateForms((current) => ({ ...current, [moduleId]: form }))
      setTopicCreateOpen((current) => ({ ...current, [moduleId]: true }))
      setOpenModules((current) => new Set(current).add(moduleId))
      setError(`topic-create:${moduleId}`, '')
    }, `topic-create-title-${moduleId}`)
  }
  const cancelTopicCreate = (moduleId) => {
    setTopicCreateOpen((current) => ({ ...current, [moduleId]: false }))
    setTopicCreateForms((current) => {
      const next = { ...current }
      delete next[moduleId]
      return next
    })
    setError(`topic-create:${moduleId}`, '')
    finishActiveForm(`topic-create:${moduleId}`)
  }
  const openTopicEdit = (topic, moduleId) => {
    const topicId = String(idOf(topic))
    const form = {
      title: topic.title || '',
      order: String(topic.order ?? nextFreeOrder(topicsFor(moduleId))),
      description: topic.description || '',
      estimatedDuration: topic.estimatedDuration ?? '',
    }
    openForm(`topic-edit:${topicId}`, form, () => {
      setTopicEditForms((current) => ({ ...current, [topicId]: form }))
      setOpenModules((current) => new Set(current).add(String(moduleId)))
      setOpenTopics((current) => new Set(current).add(topicId))
      setError(`topic-edit:${topicId}`, '')
    }, `topic-edit-title-${topicId}`)
  }
  const closeTopicEdit = (topicId) => {
    setTopicEditForms((current) => {
      const next = { ...current }
      delete next[topicId]
      return next
    })
    setError(`topic-edit:${topicId}`, '')
    finishActiveForm(`topic-edit:${topicId}`)
  }
  const submitTopicCreate = async (event, module) => {
    event.preventDefault()
    const moduleId = String(idOf(module))
    const form = topicCreateForms[moduleId]
    if (!form) return
    if (form.title.trim().length < 3 || form.title.trim().length > 150) {
      setError(`topic-create:${moduleId}`, 'Topic title must be 3–150 characters.')
      return
    }
    if (form.description.trim().length > 2000) {
      setError(`topic-create:${moduleId}`, 'Description cannot exceed 2000 characters.')
      return
    }
    if (!/^\d+$/.test(form.order) || Number(form.order) < 1) {
      setError(`topic-create:${moduleId}`, 'Order must be a positive whole number.')
      return
    }
    if (form.estimatedDuration && (!Number.isFinite(Number(form.estimatedDuration)) || Number(form.estimatedDuration) < 0)) {
      setError(`topic-create:${moduleId}`, 'Estimated duration must be zero or a positive number.')
      return
    }
    await execute(`topic-create:${moduleId}`, `topic-create:${moduleId}`, async () => {
      const response = await createTrainerTopic(moduleId, {
        title: form.title.trim(),
        description: form.description.trim(),
        order: Number(form.order),
        ...(form.estimatedDuration ? { estimatedDuration: Number(form.estimatedDuration) } : {}),
      })
      const created = response.data?.data
      if (!created?._id) throw new Error('The new topic was not returned by the server.')
      setTopicsByModule((current) => ({
        ...current,
        [moduleId]: [...(current[moduleId] || []), created].sort((left, right) => left.order - right.order),
      }))
      setResourcesByTopic((current) => ({ ...current, [String(idOf(created))]: [] }))
      setOpenTopics((current) => new Set(current).add(String(idOf(created))))
      cancelTopicCreate(moduleId)
    })
  }

  const openResourceCreate = (topic, moduleId) => {
    const topicId = String(idOf(topic))
    const form = { resourceType: 'pdf', title: '', description: '', externalUrl: '', file: null }
    openForm(`resource-create:${topicId}`, form, () => {
      setResourceCreateForms((current) => ({ ...current, [topicId]: form }))
      setResourceCreateOpen((current) => ({ ...current, [topicId]: true }))
      setOpenModules((current) => new Set(current).add(String(moduleId)))
      setOpenTopics((current) => new Set(current).add(topicId))
      setOpenResources((current) => new Set(current).add(topicId))
      setError(`resource-create:${topicId}`, '')
    }, `resource-type-${topicId}`)
  }
  const cancelResourceCreate = (topicId) => {
    setResourceCreateOpen((current) => ({ ...current, [topicId]: false }))
    setResourceCreateForms((current) => {
      const next = { ...current }
      delete next[topicId]
      return next
    })
    setError(`resource-create:${topicId}`, '')
    finishActiveForm(`resource-create:${topicId}`)
  }
  const openResourceEdit = (resource, moduleId, topicId) => {
    const resourceId = String(idOf(resource))
    const form = { title: resource.title || '', description: resource.description || '' }
    openForm(`resource-edit:${resourceId}`, form, () => {
      setResourceEditForms((current) => ({ ...current, [resourceId]: form }))
      setOpenModules((current) => new Set(current).add(String(moduleId)))
      setOpenTopics((current) => new Set(current).add(String(topicId)))
      setOpenResources((current) => new Set(current).add(String(topicId)))
      setError(`resource-edit:${resourceId}`, '')
    }, `resource-edit-title-${resourceId}`)
  }
  const closeResourceEdit = (resourceId) => {
    setResourceEditForms((current) => {
      const next = { ...current }
      delete next[resourceId]
      return next
    })
    setError(`resource-edit:${resourceId}`, '')
    finishActiveForm(`resource-edit:${resourceId}`)
  }
  const submitResourceCreate = async (event, topic) => {
    event.preventDefault()
    const topicId = String(idOf(topic))
    const form = resourceCreateForms[topicId]
    if (!form) return
    if (form.title.trim().length < 3 || form.title.trim().length > 150) {
      setError(`resource-create:${topicId}`, 'Resource title must be 3–150 characters.')
      return
    }
    if (form.description.trim().length > 2000) {
      setError(`resource-create:${topicId}`, 'Description cannot exceed 2000 characters.')
      return
    }
    if (form.resourceType === 'link') {
      try {
        const url = new URL(form.externalUrl)
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol')
      } catch {
        setError(`resource-create:${topicId}`, 'Enter a valid HTTP or HTTPS link.')
        return
      }
    } else if (!form.file) {
      setError(`resource-create:${topicId}`, 'Choose a file for this resource type.')
      return
    } else if (form.file.size > 50 * 1024 * 1024) {
      setError(`resource-create:${topicId}`, 'The selected file exceeds the 50 MB limit.')
      return
    }
    try {
      await execute(`resource-create:${topicId}`, `resource-create:${topicId}`, async () => {
        const body = new FormData()
        body.append('title', form.title.trim())
        body.append('description', form.description.trim())
        body.append('resourceType', form.resourceType)
        if (form.resourceType === 'link') body.append('externalUrl', form.externalUrl.trim())
        else body.append('file', form.file)
        setResourceUploadProgress((current) => ({ ...current, [topicId]: 0 }))
        const response = await uploadTrainerResource(topicId, body, {
          onUploadProgress: (progressEvent) => {
            const percent = progressEvent.total
              ? Math.round((progressEvent.loaded / progressEvent.total) * 100)
              : null
            setResourceUploadProgress((current) => ({ ...current, [topicId]: percent }))
          },
        })
        const created = response.data?.data
        if (!created?._id) throw new Error('The new resource was not returned by the server.')
        setResourcesByTopic((current) => ({
          ...current,
          [topicId]: [created, ...(current[topicId] || [])],
        }))
        cancelResourceCreate(topicId)
      })
    } finally {
      setResourceUploadProgress((current) => {
        const next = { ...current }
        delete next[topicId]
        return next
      })
    }
  }

  const setDestructiveAction = (kind, row, scope) => {
    const label = row.title || 'this item'
    const isArchive = kind.startsWith('archive-')
    setDestructiveTarget({
      title: isArchive ? 'Archive this item?' : `Delete ${kind}?`,
      message: isArchive
        ? `Archive "${label}"? It will no longer be available to trainees.`
        : `Delete "${label}"? This cannot be undone.`,
      confirmLabel: isArchive ? 'Archive' : 'Delete',
      run: async () => {
        const id = String(idOf(row))
        const actionId = `${kind}:${id}`
        await execute(scope, actionId, async () => {
          if (kind === 'module') {
            await deleteTrainerModuleByCoursePath(id)
            setModules((current) => current.filter((item) => String(idOf(item)) !== id))
            setTopicsByModule((current) => {
              const next = { ...current }
              delete next[id]
              return next
            })
          } else if (kind === 'topic') {
            const moduleId = String(idOf(row.module))
            await deleteTrainerTopicByCoursePath(id)
            setTopicsByModule((current) => ({
              ...current,
              [moduleId]: (current[moduleId] || []).filter((item) => String(idOf(item)) !== id),
            }))
            setResourcesByTopic((current) => {
              const next = { ...current }
              delete next[id]
              return next
            })
          } else if (kind === 'resource') {
            const topicId = String(idOf(row.topic))
            await deleteTrainerResourceByCoursePath(id)
            setResourcesByTopic((current) => ({
              ...current,
              [topicId]: (current[topicId] || []).filter((item) => String(idOf(item)) !== id),
            }))
          } else if (kind === 'assessment') {
            await deleteTrainerAssessmentByCoursePath(id)
            setAssessments((current) => current.filter((item) => String(idOf(item)) !== id))
            setAttemptCounts((current) => {
              const next = { ...current }
              delete next[id]
              return next
            })
          } else if (kind === 'archive-resource') {
            const topicId = String(idOf(row.topic))
            await archiveTrainerResource(id)
            setResourcesByTopic((current) => ({
              ...current,
              [topicId]: (current[topicId] || []).filter((item) => String(idOf(item)) !== id),
            }))
          } else if (kind === 'archive-assessment') {
            const response = await archiveTrainerAssessmentByCoursePath(id)
            const updated = response.data?.data
            if (!updated?._id) throw new Error('The archived assessment was not returned by the server.')
            setAssessments((current) => current.map((item) => String(idOf(item)) === id ? updated : item))
          }
        })
      },
    })
  }
  const confirmDestructive = async () => {
    if (!destructiveTarget) return
    setConfirmBusy(true)
    try {
      await destructiveTarget.run()
    } finally {
      setConfirmBusy(false)
      setDestructiveTarget(null)
    }
  }

  const updateModule = async (module) => {
    const moduleId = String(idOf(module))
    const form = moduleEditForms[moduleId]
    if (!form) return
    if (form.title.trim().length < 3 || form.title.trim().length > 150) {
      setError(`module-edit:${moduleId}`, 'Module title must be 3–150 characters.')
      return
    }
    if (form.description.trim().length > 2000) {
      setError(`module-edit:${moduleId}`, 'Description cannot exceed 2000 characters.')
      return
    }
    await execute(`module-edit:${moduleId}`, `module-edit:${moduleId}`, async () => {
      const response = await updateTrainerModuleByCoursePath(moduleId, {
        title: form.title.trim(),
        description: form.description.trim(),
      })
      const updated = response.data?.data
      if (!updated?._id) throw new Error('The updated module was not returned by the server.')
      setModules((current) => current.map((item) => String(idOf(item)) === moduleId ? updated : item))
      closeModuleEdit(moduleId)
    })
  }
  const updateTopic = async (topic) => {
    const topicId = String(idOf(topic))
    const form = topicEditForms[topicId]
    if (!form) return
    if (form.title.trim().length < 3 || form.title.trim().length > 150) {
      setError(`topic-edit:${topicId}`, 'Topic title must be 3–150 characters.')
      return
    }
    if (form.description.trim().length > 2000) {
      setError(`topic-edit:${topicId}`, 'Description cannot exceed 2000 characters.')
      return
    }
    if (course.status !== 'published' && (!/^\d+$/.test(form.order) || Number(form.order) < 1)) {
      setError(`topic-edit:${topicId}`, 'Order must be a positive whole number.')
      return
    }
    if (course.status !== 'published' && form.estimatedDuration && (!Number.isFinite(Number(form.estimatedDuration)) || Number(form.estimatedDuration) < 0)) {
      setError(`topic-edit:${topicId}`, 'Estimated duration must be zero or a positive number.')
      return
    }
    await execute(`topic-edit:${topicId}`, `topic-edit:${topicId}`, async () => {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        ...(course.status !== 'published' ? { order: Number(form.order) } : {}),
        ...(course.status !== 'published' && form.estimatedDuration !== ''
          ? { estimatedDuration: Number(form.estimatedDuration) }
          : {}),
      }
      const response = await updateTrainerTopicByCoursePath(topicId, payload)
      const updated = response.data?.data
      if (!updated?._id) throw new Error('The updated topic was not returned by the server.')
      const moduleId = String(idOf(topic.module))
      setTopicsByModule((current) => ({
        ...current,
        [moduleId]: (current[moduleId] || [])
          .map((item) => String(idOf(item)) === topicId ? updated : item)
          .sort((left, right) => left.order - right.order),
      }))
      closeTopicEdit(topicId)
    })
  }

  const saveResourceEdit = async (resource) => {
    const resourceId = String(idOf(resource))
    const form = resourceEditForms[resourceId]
    if (!form) return
    if (form.title.trim().length < 3 || form.title.trim().length > 150) {
      setError(`resource-edit:${resourceId}`, 'Resource title must be 3–150 characters.')
      return
    }
    if (form.description.trim().length > 2000) {
      setError(`resource-edit:${resourceId}`, 'Description cannot exceed 2000 characters.')
      return
    }
    await execute(`resource-edit:${resourceId}`, `resource-edit:${resourceId}`, async () => {
      const response = await updateTrainerResourceByCoursePath(resourceId, {
        title: form.title.trim(),
        description: form.description.trim(),
      })
      const updated = response.data?.data
      if (!updated?._id) throw new Error('The updated resource was not returned by the server.')
      const topicId = String(idOf(resource.topic))
      setResourcesByTopic((current) => ({
        ...current,
        [topicId]: (current[topicId] || []).map((item) => String(idOf(item)) === resourceId ? updated : item),
      }))
      closeResourceEdit(resourceId)
    })
  }

  const performStatusAction = (scope, operationId, operation, apply) => execute(scope, operationId, async () => {
    const response = await operation()
    const updated = response.data?.data
    if (!updated?._id) throw new Error('The updated content was not returned by the server.')
    apply(updated)
  })
  const publishModule = (moduleId) => performStatusAction(
    `module:${moduleId}`,
    `module-publish:${moduleId}`,
    () => publishTrainerModule(moduleId),
    (updated) => setModules((current) => current.map((item) => String(idOf(item)) === moduleId ? updated : item)),
  )
  const publishTopic = (moduleId, topicId) => performStatusAction(
    `topic:${topicId}`,
    `topic-publish:${topicId}`,
    () => publishTrainerTopic(topicId),
    (updated) => setTopicsByModule((current) => ({
      ...current,
      [moduleId]: (current[moduleId] || []).map((item) => String(idOf(item)) === topicId ? updated : item),
    })),
  )

  const modulesWithTopics = modules.map((module) => ({
    ...module,
    topics: topicsFor(idOf(module)),
  }))
  const addTopicAllowed = canCreateCourseContent
  const addAssessmentAllowed = canCreateCourseContent

  return <div className="cc-trainer-course-workspace">
    <header className="cc-trainer-course-workspace-header">
      <Link className="cc-trainer-course-back" to="/trainer/courses"><ChevronLeft size={18} aria-hidden="true" /> Back</Link>
      <div className="cc-trainer-course-workspace-title-row">
        <div className="cc-trainer-course-workspace-title">
          <h1 className="cc-type-heading-2">{course.title}</h1>
          <ContentStatus value={course.status} />
        </div>
        <div className="cc-trainer-course-workspace-actions">
          {canCreateCourseContent ? <Button onClick={openModuleCreate}><Plus size={16} aria-hidden="true" /> Add module</Button> : null}
          <Link className="cc-button-secondary" to={`/trainer/course/${courseId}/feedback`}>View feedback</Link>
        </div>
      </div>
    </header>

    {loadErrors.progress ? <FormFeedback error={`Progress checks unavailable; protected destructive actions are hidden. ${loadErrors.progress}`} /> : null}

    {moduleCreateOpen && activeFormKey === 'module-create' ? <Card className="cc-trainer-content-form-card">
      <h2 className="cc-type-heading-3">Add module</h2>
      <form className="cc-trainer-content-form" onSubmit={submitModuleCreate}>
        <label className="cc-trainer-content-field">
          <span>Title</span>
          <input id="trainer-module-create-title" value={moduleCreateForm.title} maxLength={150} onChange={(event) => setModuleCreateForm((current) => ({ ...current, title: event.target.value }))} />
        </label>
        <label className="cc-trainer-content-field">
          <span>Order</span>
          <input type="number" min="1" step="1" value={moduleCreateForm.order} onChange={(event) => setModuleCreateForm((current) => ({ ...current, order: event.target.value }))} />
        </label>
        <label className="cc-trainer-content-field cc-trainer-content-wide">
          <span>Description (optional)</span>
          <textarea rows="3" maxLength={2000} value={moduleCreateForm.description} onChange={(event) => setModuleCreateForm((current) => ({ ...current, description: event.target.value }))} />
        </label>
        <FormFeedback error={errors['module-create']} />
        <div className="cc-trainer-content-form-actions">
          <Button variant="secondary" onClick={() => closeForm('module-create', cancelModuleCreate)}>Cancel</Button>
          <Button type="submit" disabled={actionId === `module-create:${courseId}`}>Add module</Button>
        </div>
      </form>
    </Card> : null}

    <section className="cc-trainer-course-content-section" aria-labelledby="course-content-title">
      <div className="cc-trainer-course-content-heading">
        <h2 id="course-content-title" className="cc-type-heading-3">Course content</h2>
        {modules.length ? <div className="cc-trainer-content-expansion-actions">
          <Button variant="utility" disabled={loading || allExpanded} onClick={expandAll}>Expand all</Button>
          <Button variant="utility" disabled={loading || !anyExpanded} onClick={collapseAll}>Collapse all</Button>
        </div> : null}
      </div>
      {loading ? <p className="cc-trainer-content-hint" role="status">Loading modules, topics, resources, and assessments…</p> : null}
      {modulesWithTopics.length ? <div className="cc-trainer-module-list">
        {modulesWithTopics.map((module) => {
          const moduleId = String(idOf(module))
          const moduleOpen = openModules.has(moduleId)
          const moduleScope = `module:${moduleId}`
          const moduleEdit = activeFormKey === `module-edit:${moduleId}` ? moduleEditForms[moduleId] : null
          const moduleCanEdit = courseIsMutable
          const publishedCourse = course.status === 'published'
          const moduleChecksComplete = progressAvailable &&
            Object.prototype.hasOwnProperty.call(topicsByModule, moduleId) &&
            !loadErrors[`topics:${moduleId}`] &&
            moduleAttemptChecksComplete(module)
          const moduleBlockedByProgress = publishedCourse && moduleHasProgressOrAttempts(module)
          const canDeleteModule = moduleCanEdit && (!publishedCourse || (moduleChecksComplete && !moduleBlockedByProgress))
          const canUnpublishModule = moduleCanEdit && module.status === 'published' &&
            (!publishedCourse || (moduleChecksComplete && !moduleBlockedByProgress))
          return <article className="cc-trainer-content-item" key={moduleId}>
            <div className="cc-trainer-content-item-heading">
              <button className="cc-trainer-content-toggle" type="button" aria-expanded={moduleOpen} aria-controls={`module-panel-${moduleId}`} onClick={() => toggleSet(setOpenModules, moduleId)}>
                <ChevronDown size={18} aria-hidden="true" />
                <span>{module.title}</span>
                <ContentStatus value={module.status} />
                <span className="cc-trainer-content-count">Topics ({loading ? '…' : loadErrors[`topics:${moduleId}`] ? '—' : module.topics.length})</span>
              </button>
              <div className="cc-trainer-content-item-actions">
                <Button variant="icon" title="Move module up" aria-label={`Move ${module.title} up`} disabled={String(idOf(modules[0])) === moduleId || actionId === `module-reorder:${moduleId}`} onClick={() => reorderModule(moduleId, -1)}><ArrowUp size={15} aria-hidden="true" /></Button>
                <Button variant="icon" title="Move module down" aria-label={`Move ${module.title} down`} disabled={String(idOf(modules[modules.length - 1])) === moduleId || actionId === `module-reorder:${moduleId}`} onClick={() => reorderModule(moduleId, 1)}><ArrowDown size={15} aria-hidden="true" /></Button>
                {addTopicAllowed ? <Button variant="utility" onClick={() => openTopicCreate(module)}><Plus size={15} aria-hidden="true" /> Add topic</Button> : null}
                {module.status === 'draft' && !courseIsArchived ? <Button variant="utility" disabled={actionId === `module-publish:${moduleId}`} onClick={() => publishModule(moduleId)}>Publish</Button> : null}
                {canUnpublishModule ? <Button variant="utility" disabled={actionId === `module-unpublish:${moduleId}`} onClick={() => performStatusAction(moduleScope, `module-unpublish:${moduleId}`, () => unpublishTrainerModuleByCoursePath(moduleId), (updated) => setModules((current) => current.map((item) => String(idOf(item)) === moduleId ? updated : item)))}>Unpublish</Button> : null}
                {moduleCanEdit ? <Button variant="utility" onClick={() => openModuleEdit(module)}>Edit</Button> : null}
                {canDeleteModule ? <Button variant="utility" className="cc-trainer-content-delete" onClick={() => setDestructiveAction('module', module, moduleScope)}><Trash2 size={15} aria-hidden="true" /> Delete</Button> : null}
              </div>
            </div>
            {errors[moduleScope] ? <FormFeedback error={errors[moduleScope]} /> : null}
            {publishedCourse && !moduleChecksComplete ? <p className="cc-trainer-content-hint">Progress or attempt checks are incomplete; deletion and unpublishing are unavailable.</p> : null}
            <div className="cc-trainer-content-panel" id={`module-panel-${moduleId}`} hidden={!moduleOpen}>
              {moduleEdit ? <form className="cc-trainer-content-form cc-trainer-content-inline-form cc-trainer-module-form" onSubmit={(event) => { event.preventDefault(); updateModule(module) }}>
                <h3 className="cc-type-heading-4">Edit module</h3>
                <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Title</span><input id={`module-edit-title-${moduleId}`} value={moduleEdit.title} maxLength={150} onChange={(event) => setModuleEditForms((current) => ({ ...current, [moduleId]: { ...current[moduleId], title: event.target.value } }))} /></label>
                <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Description</span><textarea rows="3" maxLength={2000} value={moduleEdit.description} onChange={(event) => setModuleEditForms((current) => ({ ...current, [moduleId]: { ...current[moduleId], description: event.target.value } }))} /></label>
                <FormFeedback error={errors[`module-edit:${moduleId}`]} />
                <div className="cc-trainer-content-form-actions">
                  <Button variant="secondary" onClick={() => closeForm(`module-edit:${moduleId}`, () => closeModuleEdit(moduleId))}>Cancel</Button>
                  <Button type="submit" disabled={actionId === `module-edit:${moduleId}`}>Save module</Button>
                </div>
              </form> : null}

              {topicCreateOpen[moduleId] && activeFormKey === `topic-create:${moduleId}` ? <form className="cc-trainer-content-form cc-trainer-content-inline-form cc-trainer-topic-form" onSubmit={(event) => submitTopicCreate(event, module)}>
                <h3 className="cc-type-heading-4 cc-trainer-topic-form-heading">Add topic</h3>
                <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Title</span><input id={`topic-create-title-${moduleId}`} value={topicCreateForms[moduleId]?.title || ''} maxLength={150} onChange={(event) => setTopicCreateForms((current) => ({ ...current, [moduleId]: { ...current[moduleId], title: event.target.value } }))} /></label>
                <label className="cc-trainer-content-field"><span>Order</span><input type="number" min="1" step="1" value={topicCreateForms[moduleId]?.order || ''} onChange={(event) => setTopicCreateForms((current) => ({ ...current, [moduleId]: { ...current[moduleId], order: event.target.value } }))} /></label>
                <label className="cc-trainer-content-field"><span>Estimated duration (optional)</span><input type="number" min="0" step="any" value={topicCreateForms[moduleId]?.estimatedDuration || ''} onChange={(event) => setTopicCreateForms((current) => ({ ...current, [moduleId]: { ...current[moduleId], estimatedDuration: event.target.value } }))} /></label>
                <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Description</span><textarea rows="3" maxLength={2000} value={topicCreateForms[moduleId]?.description || ''} onChange={(event) => setTopicCreateForms((current) => ({ ...current, [moduleId]: { ...current[moduleId], description: event.target.value } }))} /></label>
                <FormFeedback error={errors[`topic-create:${moduleId}`]} />
                <div className="cc-trainer-content-form-actions">
                  <Button variant="secondary" onClick={() => closeForm(`topic-create:${moduleId}`, () => cancelTopicCreate(moduleId))}>Cancel</Button>
                  <Button type="submit" disabled={actionId === `topic-create:${moduleId}`}>Add topic</Button>
                </div>
              </form> : null}

              {loadErrors[`topics:${moduleId}`] ? <FormFeedback error={loadErrors[`topics:${moduleId}`]} /> : null}
              {module.topics.length ? <div className="cc-trainer-topic-list">
                {module.topics.map((topic) => {
                  const topicId = String(idOf(topic))
                  const topicOpen = openTopics.has(topicId)
                  const resourceOpen = openResources.has(topicId)
                  const topicScope = `topic:${topicId}`
                  const topicEdit = activeFormKey === `topic-edit:${topicId}` ? topicEditForms[topicId] : null
                  const topicCanEdit = courseIsMutable
                  const publishedCourse = course.status === 'published'
                  const topicChecksComplete = progressAvailable && topicAttemptChecksComplete(topic)
                  const topicBlockedByProgress = publishedCourse && topicHasProgressOrAttempts(topic)
                  const canDeleteTopic = topicCanEdit && (!publishedCourse || (topicChecksComplete && !topicBlockedByProgress))
                  const canUnpublishTopic = topicCanEdit && topic.status === 'published' &&
                    (!publishedCourse || (topicChecksComplete && !topicBlockedByProgress))
                  const canCreateResource = courseIsMutable && module.status === 'published' && topic.status === 'published'
                  const resourceCourseBlocked = ['submitted', 'approved', 'archived'].includes(course.status)
                  const resourceBlockMessage = resourceCourseBlocked
                    ? `Resources cannot be added while the course is ${course.status}.`
                    : module.status !== 'published'
                      ? topic.status === 'draft'
                        ? 'Publish the module before publishing this topic or adding resources.'
                        : 'Publish the module before adding resources.'
                      : topic.status !== 'published'
                        ? 'Publish this topic before adding resources.'
                        : 'Resources require a published module and topic.'
                  const resourceNextStep = !resourceCourseBlocked && module.status === 'draft'
                    ? 'module'
                    : !resourceCourseBlocked && module.status === 'published' && topic.status === 'draft'
                      ? 'topic'
                      : ''
                  const resourceCreateBusy = actionId === `resource-create:${topicId}`
                  const resourceUploadBusy = typeof actionId === 'string' && actionId.startsWith('resource-create:')
                  return <article className="cc-trainer-content-item cc-trainer-topic-item" key={topicId}>
                    <div className="cc-trainer-content-item-heading">
                      <button className="cc-trainer-content-toggle" type="button" aria-expanded={topicOpen} aria-controls={`topic-panel-${topicId}`} onClick={() => toggleSet(setOpenTopics, topicId)}>
                        <ChevronDown size={18} aria-hidden="true" />
                        <span>{topic.title}</span>
                        <ContentStatus value={topic.status} />
                        <span className="cc-trainer-content-count">Resources ({loading ? '…' : loadErrors[`resources:${topicId}`] ? '—' : resourcesFor(topicId).length})</span>
                      </button>
                      <div className="cc-trainer-content-item-actions">
                        <Button variant="icon" title="Move topic up" aria-label={`Move ${topic.title} up`} disabled={module.topics[0] === topic || actionId === `topic-reorder:${topicId}`} onClick={() => reorderTopic(moduleId, topicId, -1)}><ArrowUp size={15} aria-hidden="true" /></Button>
                        <Button variant="icon" title="Move topic down" aria-label={`Move ${topic.title} down`} disabled={module.topics[module.topics.length - 1] === topic || actionId === `topic-reorder:${topicId}`} onClick={() => reorderTopic(moduleId, topicId, 1)}><ArrowDown size={15} aria-hidden="true" /></Button>
                        {topic.status === 'draft' && !courseIsArchived ? <Button
                          variant="utility"
                          disabled={module.status !== 'published' || actionId === `topic-publish:${topicId}`}
                          onClick={() => publishTopic(moduleId, topicId)}
                        >Publish</Button> : null}
                        {canUnpublishTopic ? <Button variant="utility" disabled={actionId === `topic-unpublish:${topicId}`} onClick={() => performStatusAction(topicScope, `topic-unpublish:${topicId}`, () => unpublishTrainerTopicByCoursePath(topicId), (updated) => setTopicsByModule((current) => ({
                          ...current,
                          [moduleId]: (current[moduleId] || []).map((item) => String(idOf(item)) === topicId ? updated : item),
                        })))}>Unpublish</Button> : null}
                        {topicCanEdit ? <Button variant="utility" onClick={() => openTopicEdit(topic, moduleId)}>Edit</Button> : null}
                        {canDeleteTopic ? <Button variant="utility" className="cc-trainer-content-delete" onClick={() => setDestructiveAction('topic', topic, topicScope)}><Trash2 size={15} aria-hidden="true" /> Delete</Button> : null}
                      </div>
                    </div>
                    {errors[topicScope] ? <FormFeedback error={errors[topicScope]} /> : null}
                    {publishedCourse && !topicChecksComplete ? <p className="cc-trainer-content-hint">Progress or attempt checks are incomplete; deletion and unpublishing are unavailable.</p> : null}
                    <div className="cc-trainer-content-panel" id={`topic-panel-${topicId}`} hidden={!topicOpen}>
                      {topicEdit ? <form className="cc-trainer-content-form cc-trainer-content-inline-form cc-trainer-topic-form" onSubmit={(event) => { event.preventDefault(); updateTopic(topic) }}>
                        <h4 className="cc-trainer-topic-form-heading">Edit topic</h4>
                        <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Title</span><input id={`topic-edit-title-${topicId}`} value={topicEdit.title} maxLength={150} onChange={(event) => setTopicEditForms((current) => ({ ...current, [topicId]: { ...current[topicId], title: event.target.value } }))} /></label>
                        {course.status !== 'published' ? <label className="cc-trainer-content-field"><span>Order</span><input type="number" min="1" step="1" value={topicEdit.order} onChange={(event) => setTopicEditForms((current) => ({ ...current, [topicId]: { ...current[topicId], order: event.target.value } }))} /></label> : null}
                        {course.status !== 'published' ? <label className="cc-trainer-content-field"><span>Estimated duration (optional)</span><input type="number" min="0" step="any" value={topicEdit.estimatedDuration} onChange={(event) => setTopicEditForms((current) => ({ ...current, [topicId]: { ...current[topicId], estimatedDuration: event.target.value } }))} /></label> : null}
                        <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Description</span><textarea rows="3" maxLength={2000} value={topicEdit.description} onChange={(event) => setTopicEditForms((current) => ({ ...current, [topicId]: { ...current[topicId], description: event.target.value } }))} /></label>
                        <FormFeedback error={errors[`topic-edit:${topicId}`]} />
                        <div className="cc-trainer-content-form-actions">
                          <Button variant="secondary" onClick={() => closeForm(`topic-edit:${topicId}`, () => closeTopicEdit(topicId))}>Cancel</Button>
                          <Button type="submit" disabled={actionId === `topic-edit:${topicId}`}>Save topic</Button>
                        </div>
                      </form> : null}
                      <div className="cc-trainer-resource-accordion">
                        <div className="cc-trainer-content-item-heading">
                          <button className="cc-trainer-content-toggle" type="button" aria-expanded={resourceOpen} aria-controls={`resource-panel-${topicId}`} onClick={() => toggleSet(setOpenResources, topicId)}>
                            <ChevronDown size={18} aria-hidden="true" />
                            <span>Resources ({loading ? '…' : loadErrors[`resources:${topicId}`] ? '—' : resourcesFor(topicId).length})</span>
                          </button>
                          {canCreateResource ? <Button variant="utility" className="cc-trainer-content-row-action" onClick={() => openResourceCreate(topic, moduleId)}><Plus size={15} aria-hidden="true" /> Add resource</Button> : resourceNextStep === 'module' ? <Button
                            variant="utility"
                            className="cc-trainer-content-row-action"
                            disabled={actionId === `module-publish:${moduleId}`}
                            onClick={() => publishModule(moduleId)}
                          >Publish module</Button> : resourceNextStep === 'topic' ? <Button
                            variant="utility"
                            className="cc-trainer-content-row-action"
                            disabled={actionId === `topic-publish:${topicId}`}
                            onClick={() => publishTopic(moduleId, topicId)}
                          >Publish topic</Button> : null}
                        </div>
                        <div className="cc-trainer-content-panel" id={`resource-panel-${topicId}`} hidden={!resourceOpen}>
                      {!canCreateResource ? <div className="cc-trainer-resource-gate" role="note"><p>{resourceBlockMessage}</p></div> : null}
                      {resourceCreateOpen[topicId] && activeFormKey === `resource-create:${topicId}` ? <form className="cc-trainer-content-form cc-trainer-content-inline-form cc-trainer-resource-create-form" onSubmit={(event) => submitResourceCreate(event, topic)}>
                        <h4 className="cc-trainer-resource-form-heading">Add resource</h4>
                        <AdminSelectField
                          id={`resource-type-${topicId}`}
                          className="cc-trainer-resource-type-field"
                          label="Type"
                          value={resourceCreateForms[topicId]?.resourceType || 'pdf'}
                          disabled={resourceUploadBusy}
                          onChange={(event) => setResourceCreateForms((current) => ({ ...current, [topicId]: { ...current[topicId], resourceType: event.target.value, file: null, externalUrl: '' } }))}
                          options={[
                            { value: 'pdf', label: 'PDF' },
                            { value: 'presentation', label: 'Presentation' },
                            { value: 'video', label: 'Video' },
                            { value: 'document', label: 'Document' },
                            { value: 'link', label: 'Link' },
                          ]}
                        />
                        <label className="cc-trainer-content-field cc-trainer-resource-title-field"><span>Title</span><input disabled={resourceUploadBusy} maxLength={150} value={resourceCreateForms[topicId]?.title || ''} onChange={(event) => setResourceCreateForms((current) => ({ ...current, [topicId]: { ...current[topicId], title: event.target.value } }))} /></label>
                        <label className="cc-trainer-content-field cc-trainer-content-wide"><span>Description (optional)</span><textarea disabled={resourceUploadBusy} rows="3" maxLength={2000} value={resourceCreateForms[topicId]?.description || ''} onChange={(event) => setResourceCreateForms((current) => ({ ...current, [topicId]: { ...current[topicId], description: event.target.value } }))} /></label>
                        {resourceCreateForms[topicId]?.resourceType === 'link'
                          ? <label className="cc-trainer-content-field cc-trainer-content-wide"><span>HTTP or HTTPS URL</span><input type="url" disabled={resourceUploadBusy} value={resourceCreateForms[topicId]?.externalUrl || ''} onChange={(event) => setResourceCreateForms((current) => ({ ...current, [topicId]: { ...current[topicId], externalUrl: event.target.value } }))} /></label>
                          : <label
                            className="cc-trainer-resource-drop-area cc-trainer-content-wide"
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                              event.preventDefault()
                              if (resourceUploadBusy) return
                              const file = event.dataTransfer.files?.[0]
                              if (file) setResourceCreateForms((current) => ({ ...current, [topicId]: { ...current[topicId], file } }))
                            }}
                          >
                            <input
                              className="cc-trainer-resource-file-input"
                              type="file"
                              disabled={resourceUploadBusy}
                              accept={fileAccept}
                              aria-label="Choose a resource file"
                              onChange={(event) => setResourceCreateForms((current) => ({ ...current, [topicId]: { ...current[topicId], file: event.target.files?.[0] || null } }))}
                            />
                            <span className="cc-trainer-resource-drop-title">
                              {resourceCreateForms[topicId]?.file?.name || 'Drop a file here or choose one'}
                            </span>
                            <span className="cc-trainer-content-hint">{fileLimitDescription}</span>
                          </label>}
                        {resourceCreateBusy ? <div className="cc-trainer-resource-upload-status" role="status" aria-live="polite">
                          <progress
                            className="cc-trainer-resource-upload-progress"
                            max="100"
                            value={typeof resourceUploadProgress[topicId] === 'number' ? resourceUploadProgress[topicId] : undefined}
                            aria-label="Resource upload progress"
                          />
                          <span>{typeof resourceUploadProgress[topicId] === 'number' ? `Uploading ${resourceUploadProgress[topicId]}%` : 'Uploading…'}</span>
                        </div> : null}
                        <FormFeedback error={errors[`resource-create:${topicId}`]} />
                        <div className="cc-trainer-content-form-actions">
                          <Button variant="secondary" disabled={resourceUploadBusy} onClick={() => closeForm(`resource-create:${topicId}`, () => cancelResourceCreate(topicId))}>Cancel</Button>
                          <Button type="submit" disabled={resourceUploadBusy}>{resourceCreateBusy ? 'Uploading…' : 'Add resource'}</Button>
                        </div>
                      </form> : null}
                      {loadErrors[`resources:${topicId}`] ? <FormFeedback error={loadErrors[`resources:${topicId}`]} /> : null}
                      {resourcesFor(topicId).length ? <div className="cc-trainer-resource-list">
                        <table className="cc-trainer-resource-table" aria-label="Topic resources">
                          <thead>
                            <tr><th scope="col">Name</th><th scope="col">Description</th><th scope="col">Type</th><th scope="col">Status</th><th scope="col">Actions</th></tr>
                          </thead>
                          <tbody>
                            {resourcesFor(topicId).map((resource) => {
                              const resourceId = String(idOf(resource))
                              const resourceEdit = activeFormKey === `resource-edit:${resourceId}` ? resourceEditForms[resourceId] : null
                              const resourceScope = `resource:${resourceId}`
                              const canEditResource = courseIsMutable
                              const progressBlocksResourceDelete = topic.status === 'published' && resourceHasProgress(topic)
                              const canDeleteResource = courseIsMutable &&
                                (topic.status !== 'published' || (progressAvailable && !progressBlocksResourceDelete))
                              return <tr key={resourceId}>
                                {resourceEdit ? <td colSpan="5">
                                  <form className="cc-trainer-resource-edit-form" onSubmit={(event) => { event.preventDefault(); saveResourceEdit(resource) }}>
                                    <h4>Edit resource</h4>
                                    <label className="cc-trainer-content-field">
                                      <span>Title</span>
                                      <input id={`resource-edit-title-${resourceId}`} maxLength={150} value={resourceEdit.title} onChange={(event) => setResourceEditForms((current) => ({ ...current, [resourceId]: { ...current[resourceId], title: event.target.value } }))} />
                                    </label>
                                    <label className="cc-trainer-content-field">
                                      <span>Description</span>
                                      <textarea rows="3" maxLength={2000} value={resourceEdit.description} onChange={(event) => setResourceEditForms((current) => ({ ...current, [resourceId]: { ...current[resourceId], description: event.target.value } }))} />
                                    </label>
                                    <FormFeedback error={errors[`resource-edit:${resourceId}`]} />
                                    <div className="cc-trainer-content-form-actions">
                                      <Button variant="secondary" onClick={() => closeForm(`resource-edit:${resourceId}`, () => closeResourceEdit(resourceId))}>Cancel</Button>
                                      <Button type="submit" disabled={actionId === `resource-edit:${resourceId}`}>Save resource</Button>
                                    </div>
                                  </form>
                                </td> : <>
                                  <td data-label="Name">
                                    <div className="cc-trainer-resource-name">
                                      <FileText size={16} aria-hidden="true" />
                                      {resource.resourceType === 'link' && resource.externalUrl
                                        ? <a href={resource.externalUrl} target="_blank" rel="noreferrer">{resource.title}</a>
                                        : <strong>{resource.title}</strong>}
                                    </div>
                                  </td>
                                  <td data-label="Description">{resource.description || '—'}</td>
                                  <td data-label="Type"><Badge tone="muted">{resource.resourceType}</Badge></td>
                                  <td data-label="Status"><ContentStatus value={resource.status} /></td>
                                  <td data-label="Actions">
                                    <div className="cc-trainer-content-item-actions">
                                      {canEditResource ? <Button variant="icon" className="cc-trainer-resource-action" title={`Edit ${resource.title}`} aria-label={`Edit ${resource.title}`} onClick={() => openResourceEdit(resource, moduleId, topicId)}><Pencil size={16} aria-hidden="true" /></Button> : null}
                                      {resource.status === 'active' ? <Button variant="icon" className="cc-trainer-resource-action" title={`Archive ${resource.title}`} aria-label={`Archive ${resource.title}`} onClick={() => setDestructiveAction('archive-resource', resource, resourceScope)}><Archive size={16} aria-hidden="true" /></Button> : null}
                                      {canDeleteResource ? <Button variant="icon" className="cc-trainer-resource-action cc-trainer-resource-action-delete" title={`Delete ${resource.title}`} aria-label={`Delete ${resource.title}`} onClick={() => setDestructiveAction('resource', resource, resourceScope)}><Trash2 size={16} aria-hidden="true" /></Button> : null}
                                    </div>
                                    {errors[resourceScope] ? <FormFeedback error={errors[resourceScope]} /> : null}
                                  </td>
                                </>}
                              </tr>
                            })}
                          </tbody>
                        </table>
                      </div> : !loadErrors[`resources:${topicId}`] ? <p className="cc-trainer-content-hint">No resources.</p> : null}
                      {topic.status === 'published' && !progressAvailable ? <p className="cc-trainer-content-hint">Progress could not be checked; deletion is unavailable.</p> : null}
                        </div>
                      </div>
                    </div>
                  </article>
                })}
              </div> : <p className="cc-trainer-content-hint">No topics.</p>}
            </div>
          </article>
        })}
      </div> : !loading ? <EmptyState title="No modules yet." /> : null}
    </section>

    <section className="cc-trainer-course-content-section" aria-labelledby="assessments-heading">
      <div className="cc-trainer-course-content-heading">
        <h2 id="assessments-heading" className="cc-type-heading-3">Assessments ({loading ? '…' : assessments.length})</h2>
        {addAssessmentAllowed ? <Link className="cc-button-primary cc-trainer-assessment-create-link" to={`/trainer/course/${courseId}/assessments/new`}><Plus size={16} aria-hidden="true" /> Create assessment</Link> : null}
      </div>
      {loadErrors.assessments ? <FormFeedback error={loadErrors.assessments} /> : null}
      {assessments.length ? <div className="cc-trainer-assessment-list">
        {assessments.map((assessment) => {
          const assessmentId = String(idOf(assessment))
          const scope = `assessment:${assessmentId}`
          const canModify = courseIsMutable
          const attemptCount = attemptCounts[assessmentId]
          const hasAttempts = attemptCount > 0
          const attemptsKnown = attemptCount !== undefined && !attemptCountErrors[assessmentId]
          const canDeleteOrArchive = canModify && attemptsKnown && !hasAttempts
          const canPublish = assessment.status !== 'published' && assessment.status !== 'archived' &&
            course.status === 'published' &&
            (!assessment.module || modules.some((module) => String(idOf(module)) === String(idOf(assessment.module)) && module.status === 'published'))
          const canUnpublish = assessment.status === 'published' && canDeleteOrArchive
          const busy = actionId === `assessment-publish:${assessmentId}` || actionId === `assessment-unpublish:${assessmentId}`
          return <article className="cc-trainer-assessment-row" key={assessmentId}>
            <div className="cc-trainer-assessment-row-header">
              <div>
                <h3>{assessment.title}</h3>
                {assessment.description ? <p>{assessment.description}</p> : null}
              </div>
              <ContentStatus value={assessment.status} />
            </div>
            <div className="cc-trainer-assessment-meta">
              <span>{assessment.duration} min</span>
              <span>{assessment.questions?.length || 0} questions</span>
              <span>{assessment.totalMarks} total marks</span>
              <span>Pass: {assessment.passingMarks}</span>
              <span>{hasAttempts ? `${attemptCount} attempt${attemptCount === 1 ? '' : 's'}` : attemptsKnown ? 'No attempts' : 'Checking attempts…'}</span>
            </div>
            <div className="cc-trainer-content-item-actions">
              {canModify ? <Link className="cc-button-utility cc-trainer-assessment-edit-link" to={`/trainer/course/${courseId}/assessments/${assessmentId}/edit`}><Pencil size={15} aria-hidden="true" /> Edit</Link> : null}
              {canPublish ? <Button variant="utility" disabled={busy} onClick={() => performStatusAction(scope, `assessment-publish:${assessmentId}`, () => publishTrainerAssessment(assessmentId), (updated) => setAssessments((current) => current.map((item) => String(idOf(item)) === assessmentId ? updated : item)))}>Publish</Button> : null}
              {canUnpublish ? <Button variant="utility" disabled={busy} onClick={() => performStatusAction(scope, `assessment-unpublish:${assessmentId}`, () => unpublishTrainerAssessmentByCoursePath(assessmentId), (updated) => setAssessments((current) => current.map((item) => String(idOf(item)) === assessmentId ? updated : item)))}>Unpublish</Button> : null}
              {canDeleteOrArchive && assessment.status !== 'archived' ? <Button variant="utility" onClick={() => setDestructiveAction('archive-assessment', assessment, scope)}>Archive</Button> : null}
              {canDeleteOrArchive ? <Button variant="utility" className="cc-trainer-content-delete" onClick={() => setDestructiveAction('assessment', assessment, scope)}><Trash2 size={15} aria-hidden="true" /> Delete</Button> : null}
            </div>
            {attemptCountErrors[assessmentId] ? <FormFeedback error={`Could not verify attempt history; delete, archive, and unpublish are unavailable. ${attemptCountErrors[assessmentId]}`} /> : null}
            {errors[scope] ? <FormFeedback error={errors[scope]} /> : null}
          </article>
        })}
      </div> : !loadErrors.assessments ? <EmptyState title="No assessments yet." /> : null}
    </section>

    <ConfirmDialog
      isOpen={Boolean(destructiveTarget)}
      title={destructiveTarget?.title}
      message={destructiveTarget?.message}
      confirmLabel={destructiveTarget?.confirmLabel}
      onConfirm={confirmDestructive}
      onCancel={() => setDestructiveTarget(null)}
      submitting={confirmBusy}
    />
    <ConfirmDialog
      isOpen={discardFormOpen}
      title="Discard unsaved changes?"
      message="Your unsaved changes will be lost. Continue?"
      confirmLabel="Discard changes"
      onConfirm={confirmDiscardForm}
      onCancel={cancelDiscardForm}
    />
  </div>
}

const loadAllProgress = async (courseId) => {
  const firstResponse = await getTrainerProgress(courseId, { page: 1, limit: 100 })
  const totalPages = Math.max(1, Number(firstResponse.data?.totalPages) || 1)
  const remaining = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => getTrainerProgress(courseId, { page: index + 2, limit: 100 })),
  )
  return [...listOf(firstResponse), ...remaining.flatMap(listOf)]
}

export default CourseWorkspace
