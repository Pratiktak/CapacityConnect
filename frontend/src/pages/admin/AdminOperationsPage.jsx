import { useCallback, useEffect, useState } from 'react'
import {
  createAchievement,
  createAnnouncement,
  getAdminAchievements,
  getAdminAnnouncements,
  getAdminReport,
  getAdminUsers,
  getCleanupTasks,
  getTraineePerformance,
  removeAchievementImage,
  retryCleanupTask,
  uploadAchievementImage,
  updateAchievement,
  updateAnnouncement,
} from '../../api/admin.js'
import { getApiErrorMessage } from '../../api/client.js'
import AdminPageShell from '../../components/admin/AdminPageShell.jsx'
import { Achievements, Announcements, Cleanup, Reports } from '../../components/admin/operations/AdminOperationSections.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import { emptyAchievementForm, useAdminWorkspaceState } from '../../components/layout/AdminWorkspaceState.js'

const titleFor = (operation) => ({
  reports: 'Reports and analytics',
  announcements: 'Announcements',
  cleanup: 'Credential cleanup',
  achievements: 'Achievements',
}[operation] || 'Operations')

const emptyAnnouncementForm = () => ({ title: '', message: '', targetAudience: 'all', expiresAt: '' })
const AdminOperationsPage = ({ operation }) => {
  const [state, setState] = useState({ loading: true, error: '', data: null, operation: null })
  const [action, setAction] = useState({ id: '', error: '' })
  const [page, setPage] = useState(1)
  const [reportType, setReportType] = useState('courses')
  const [reportFilters, setReportFilters] = useState({ startDate: '', endDate: '', status: '', trainee: '' })
  const [appliedReportFilters, setAppliedReportFilters] = useState({ startDate: '', endDate: '', status: '', trainee: '' })
  const [trainees, setTrainees] = useState([])
  const [announcementForm, setAnnouncementForm] = useState(emptyAnnouncementForm)
  const [editingAnnouncement, setEditingAnnouncement] = useState('')
  const {
    achievementForm,
    setAchievementForm,
    editingAchievement,
    setEditingAchievement,
  } = useAdminWorkspaceState()
  const [achievementSavePending, setAchievementSavePending] = useState(false)

  const load = useCallback(async () => {
    setState((current) => current.operation === operation
      ? { ...current, loading: true, error: '' }
      : { loading: true, error: '', data: null, operation: null })

    try {
      let response

      if (operation === 'reports') {
        if (reportType === 'performance' && !appliedReportFilters.trainee) {
          throw new Error('Select a trainee to load performance.')
        }

        const params = {
          page,
          limit: 20,
          startDate: appliedReportFilters.startDate || undefined,
          endDate: appliedReportFilters.endDate || undefined,
          status: appliedReportFilters.status || undefined,
          trainee: appliedReportFilters.trainee || undefined,
        }

        response = reportType === 'performance'
          ? await getTraineePerformance(appliedReportFilters.trainee, params)
          : await getAdminReport(reportType, params)
      } else if (operation === 'announcements') {
        response = await getAdminAnnouncements({ page, limit: 20 })
      } else if (operation === 'cleanup') {
        response = await getCleanupTasks({ page, limit: 20 })
      } else if (operation === 'achievements') {
        response = await getAdminAchievements({ page, limit: 20 })
      }

      setState({ loading: false, error: '', data: response?.data, operation })
    } catch (error) {
      setState((current) => ({
        ...current,
        loading: false,
        error: getApiErrorMessage(error),
        data: current.operation === operation ? current.data : null,
      }))
    }
  }, [appliedReportFilters, operation, page, reportType])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setPage(1)
    setEditingAnnouncement('')
  }, [operation, reportType])

  useEffect(() => {
    setAction({ id: '', error: '' })
  }, [operation])

  useEffect(() => {
    if (!action.error) return undefined
    const timeout = window.setTimeout(() => setAction((current) => ({ ...current, error: '' })), 5000)
    return () => window.clearTimeout(timeout)
  }, [action.error])

  useEffect(() => {
    if (operation !== 'reports') return undefined

    getAdminUsers({ role: 'trainee', limit: 100 })
      .then((response) => setTrainees(response.data?.data || []))
      .catch(() => setTrainees([]))

    return undefined
  }, [operation])

  const runAction = async (id, callback) => {
    setAction({ id, error: '' })

    try {
      await callback()
      await load()
    } catch (error) {
      setAction({ id: '', error: getApiErrorMessage(error) })
    } finally {
      setAction((current) => ({ ...current, id: '' }))
    }
  }

  const payloadDate = (value) => value ? new Date(value).toISOString() : undefined
  const hasCurrentData = state.operation === operation && state.data !== null
  const data = hasCurrentData ? (state.data?.data || state.data || {}) : {}

  const saveAnnouncement = async () => {
    const payload = { ...announcementForm, expiresAt: payloadDate(announcementForm.expiresAt) }
    if (editingAnnouncement) await updateAnnouncement(editingAnnouncement, payload)
    else await createAnnouncement(payload)
    setAnnouncementForm(emptyAnnouncementForm())
    setEditingAnnouncement('')
  }

  const saveAchievement = async () => {
    setAchievementSavePending(true)
    try {
      const uploadMode = achievementForm.imageMode === 'upload'
      const imageFile = achievementForm.imageFile
      const payload = {
        title: achievementForm.title,
        description: achievementForm.description,
      }
      if (!uploadMode || !editingAchievement) payload.imageUrl = uploadMode ? null : achievementForm.imageUrl.trim() || null

      let achievementId = editingAchievement
      if (achievementId) await updateAchievement(achievementId, payload)
      else {
        const response = await createAchievement(payload)
        achievementId = response.data?.data?._id || response.data?.data?.id
        if (!achievementId) throw new Error('Achievement was created but its ID was not returned.')
        setEditingAchievement(achievementId)
      }

      if (uploadMode && imageFile) {
        await uploadAchievementImage(achievementId, imageFile)
      }

      setAchievementForm(emptyAchievementForm())
      setEditingAchievement('')
    } finally {
      setAchievementSavePending(false)
    }
  }

  const removeAchievementImageFromForm = async () => {
    if (!editingAchievement) {
      setAchievementForm((current) => ({ ...current, imageUrl: '', imageFile: null }))
      return
    }
    await runAction(editingAchievement, async () => {
      await removeAchievementImage(editingAchievement)
      setAchievementForm((current) => ({ ...current, imageUrl: '', imageFile: null }))
    })
  }

  const applyReportFilters = (nextFilters) => {
    setAppliedReportFilters(nextFilters)
    setPage(1)
  }

  const resetReportDates = () => {
    const nextFilters = { ...reportFilters, startDate: '', endDate: '' }
    setReportFilters(nextFilters)
    applyReportFilters(nextFilters)
  }

  const isReportsOperation = operation === 'reports'

  return (
    <AdminPageShell
      key={operation}
      title={titleFor(operation)}
      description="Operational tools and analytics."
        loading={isReportsOperation ? false : !hasCurrentData && !state.error}
        error={isReportsOperation || hasCurrentData ? '' : state.error}
      onRetry={load}
      loadingLabel="Loading operations…"
        motionReady={hasCurrentData}
    >
      <div className="cc-admin-content">
        {action.error ? <ErrorState message={action.error} /> : null}

        {operation === 'reports' ? (
          <Reports
            data={data}
            type={reportType}
            setType={(value) => {
              setReportType(value)
              setPage(1)
            }}
            filters={reportFilters}
            setFilters={setReportFilters}
            trainees={trainees}
            appliedFilters={appliedReportFilters}
            loading={state.loading}
            error={state.error}
            onApply={applyReportFilters}
            onResetDates={resetReportDates}
          />
        ) : null}

        {operation === 'announcements' ? (
          <Announcements
            data={data}
            form={announcementForm}
            setForm={setAnnouncementForm}
            editingId={editingAnnouncement}
            setEditingId={setEditingAnnouncement}
            onSave={() => runAction(editingAnnouncement || 'new-announcement', saveAnnouncement)}
            onAction={runAction}
            loading={state.loading}
            error={state.error}
            onRetry={load}
          />
        ) : null}

        {operation === 'cleanup' ? (
          <Cleanup data={data} onRetry={(id) => runAction(id, () => retryCleanupTask(id))} loading={state.loading} error={state.error} onReload={load} />
        ) : null}

        {operation === 'achievements' ? (
          <Achievements
            data={data}
            form={achievementForm}
            setForm={setAchievementForm}
            editingId={editingAchievement}
            setEditingId={setEditingAchievement}
            onSave={() => runAction(editingAchievement || 'new-achievement', saveAchievement)}
            onAction={runAction}
            loading={state.loading}
            error={state.error}
            onRetry={load}
            actionId={action.id}
            saving={achievementSavePending}
            onRemoveImage={removeAchievementImageFromForm}
          />
        ) : null}
      </div>
    </AdminPageShell>
  )
}

export default AdminOperationsPage
