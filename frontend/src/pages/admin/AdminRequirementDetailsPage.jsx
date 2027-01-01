import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  closeTrainingRequirement,
  getEligibleReassignmentTrainers,
  getSavedTrainerMatches,
  getTrainerMatches,
  getTrainingRequirement,
  selectTrainer,
  reassignTrainer,
  updateTrainingRequirement,
  updateTrainerMatchStatus,
} from '../../api/admin.js'
import { getApiErrorMessage } from '../../api/client.js'
import AdminPageShell from '../../components/admin/AdminPageShell.jsx'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'
import {
  MatchPanel,
  RequirementDetailPanel,
  TrainerPanel,
} from '../../components/admin/dashboard/AdminDashboardSections.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'

const idOf = (value) => value?._id || value?.id || value

const AdminRequirementDetailsPage = () => {
  const { requirementId } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const statusFilter = searchParams.get('status') === 'closed' ? 'closed' : 'active'
  const listPage = Math.max(1, Number(searchParams.get('page') || 1))
  const [requirement, setRequirement] = useState({ loading: true, error: '', data: null })
  const [matches, setMatches] = useState({ loading: true, error: '', data: null })
  const [actionId, setActionId] = useState('')
  const [actionError, setActionError] = useState('')
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('details')
  const [reassignTrainerId, setReassignTrainerId] = useState('')
  const [reassignReason, setReassignReason] = useState('')
  const [reassignConfirmOpen, setReassignConfirmOpen] = useState(false)
  const [reassignTrainers, setReassignTrainers] = useState({ loading: false, error: '', data: [] })
  const [reassignError, setReassignError] = useState('')
  const [reassignSuccess, setReassignSuccess] = useState('')
  const status = requirement.data?.status

  const backToRequirements = () => navigate(`/admin/requirements?status=${statusFilter}&page=${listPage}`)

  const loadMatches = useCallback(async (status) => {
    setMatches({ loading: true, error: '', data: null })
    try {
      let response
      if (['assigned', 'closed'].includes(status)) {
        response = await getSavedTrainerMatches(requirementId)
      } else {
        await getTrainerMatches(requirementId)
        response = await getSavedTrainerMatches(requirementId)
      }
      setMatches({ loading: false, error: '', data: response.data?.data || response.data })
    } catch (error) {
      setMatches({ loading: false, error: getApiErrorMessage(error), data: null })
    }
  }, [requirementId])

  const load = useCallback(async () => {
    setRequirement({ loading: true, error: '', data: null })
    setMatches({ loading: true, error: '', data: null })
    try {
      const response = await getTrainingRequirement(requirementId)
      const data = response.data?.trainingRequirement
      if (!data) {
        setRequirement({ loading: false, error: 'Requirement not found.', data: null })
        return
      }
      setRequirement({ loading: false, error: '', data })
      await loadMatches(data.status)
    } catch (error) {
      setRequirement({ loading: false, error: getApiErrorMessage(error), data: null })
      setMatches({ loading: false, error: '', data: null })
    }
  }, [loadMatches, requirementId])

  const loadReassignmentTrainers = useCallback(async () => {
    setReassignTrainers((current) => ({ ...current, loading: true, error: '' }))
    try {
      const response = await getEligibleReassignmentTrainers(requirementId)
      setReassignTrainers({ loading: false, error: '', data: response.data?.data || [] })
    } catch (error) {
      setReassignTrainers({ loading: false, error: getApiErrorMessage(error), data: [] })
    }
  }, [requirementId])

  useEffect(() => {
    setActiveTab('details')
    setReassignSuccess('')
    load()
  }, [load])

  useEffect(() => {
    if (status === 'assigned') loadReassignmentTrainers()
  }, [loadReassignmentTrainers, status])

  useEffect(() => {
    if (!reassignSuccess) return undefined
    const timer = window.setTimeout(() => setReassignSuccess(''), 4000)
    return () => window.clearTimeout(timer)
  }, [reassignSuccess])

  const runMatchAction = async (trainerId, operation, reloadRequirement = false) => {
    setActionId(trainerId)
    setActionError('')
    try {
      await operation()
      if (reloadRequirement) await load()
      else await loadMatches(requirement.data.status)
    } catch (error) {
      setActionError(getApiErrorMessage(error))
    } finally {
      setActionId('')
    }
  }

  const openRequirement = async () => {
    setActionId('requirement')
    setActionError('')
    try {
      await updateTrainingRequirement(requirementId, { status: 'open' })
      await load()
    } catch (error) {
      setActionError(getApiErrorMessage(error))
    } finally {
      setActionId('')
    }
  }

  const closeRequirement = async () => {
    setActionId('requirement')
    setActionError('')
    try {
      await closeTrainingRequirement(requirementId)
      await load()
      return true
    } catch (error) {
      setActionError(getApiErrorMessage(error))
      return false
    } finally {
      setActionId('')
    }
  }

  const confirmClose = async () => {
    const succeeded = await closeRequirement()
    if (succeeded) setCloseDialogOpen(false)
  }

  const confirmReassignment = async () => {
    setActionId('reassign')
    setActionError('')
    setReassignError('')
    setReassignSuccess('')
    try {
      await reassignTrainer(requirementId, {
        trainerId: reassignTrainerId,
        reason: reassignReason.trim(),
      })
      setReassignSuccess('Trainer reassigned successfully.')
      setReassignConfirmOpen(false)
      setReassignTrainerId('')
      setReassignReason('')
      await load()
      await loadReassignmentTrainers()
    } catch (error) {
      setReassignConfirmOpen(false)
      const failedConditions = error?.data?.failedConditions
      setReassignError([
        getApiErrorMessage(error),
        failedConditions?.length ? failedConditions.join(' ') : '',
      ].filter(Boolean).join(' '))
      await loadReassignmentTrainers()
    } finally {
      setActionId('')
    }
  }

  const assignedTrainer = requirement.data?.assignedTrainer || null
  const reassignOptions = reassignTrainers.data
    .map((match) => ({
      value: idOf(match.trainerId),
      label: `${match.fullName || match.email || 'Trainer'} — ${Number(match.totalScore ?? match.matchScore ?? 0).toFixed(2)}/100 — ${match.category || 'No Match'}`,
    }))
  const selectedReassignTrainer = reassignTrainers.data.find(
    (match) => String(idOf(match.trainerId)) === String(reassignTrainerId),
  )
  const lowScoreWarning = selectedReassignTrainer?.isEligible && selectedReassignTrainer?.category === 'No Match'
    ? ' This trainer meets the mandatory conditions but scores below 50.'
    : ''

  return <AdminPageShell
    title="Requirement details"
    description="Review selected requirement details."
    actions={<Button variant="secondary" onClick={backToRequirements}>Back to Requirements</Button>}
    loading={false}
    error=""
    motionReady={!requirement.loading && !requirement.error}
  >
    {requirement.loading ? <LoadingState label="Loading requirement details…" /> : requirement.error ? <ErrorState message={requirement.error} onRetry={load} /> : <div className="cc-admin-requirement-details-page">
      {actionError ? <ErrorState message={actionError} /> : null}
      <div className="cc-admin-requirement-detail-header">
        <div className="cc-admin-tabs cc-admin-requirement-tabs" role="tablist" aria-label="Requirement details sections">
          {[['details', 'Details'], ['assigned', 'Assigned trainer'], ['matches', 'Matches']].map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={activeTab === value} aria-controls={`requirement-tab-${value}`} className={activeTab === value ? 'is-active' : ''} onClick={() => { setReassignSuccess(''); setActiveTab(value) }}>{label}</button>)}
        </div>
        <div className="cc-admin-inline-actions">{status === 'draft' ? <Button variant="utility" disabled={actionId === 'requirement'} onClick={openRequirement}>Open</Button> : null}{status !== 'closed' ? <Button className="cc-button-danger-outline" disabled={actionId === 'requirement'} onClick={() => setCloseDialogOpen(true)}>Close requirement</Button> : null}</div>
      </div>
      {activeTab === 'details' ? <Card id="requirement-tab-details" role="tabpanel" className="cc-page-reveal"><RequirementDetailPanel detail={requirement} /></Card> : null}
      {activeTab === 'assigned' ? <Card id="requirement-tab-assigned" role="tabpanel" className="cc-page-reveal"><TrainerPanel assignedTrainer={assignedTrainer} status={status} />
        {status === 'assigned' ? <div className="cc-admin-reassignment-form">
          {reassignSuccess ? <p className="cc-type-body-sm cc-success-message" role="status">{reassignSuccess}</p> : null}
          <h3 className="cc-type-heading-3">Reassign trainer</h3>
          {reassignTrainers.loading ? <p className="cc-type-body-sm cc-admin-reassignment-empty">Loading eligible trainers…</p> : reassignTrainers.error ? <ErrorState message={reassignTrainers.error} /> : reassignOptions.length ? <AdminSelectField id="reassign-new-trainer" label="New trainer" value={reassignTrainerId} onChange={(event) => setReassignTrainerId(event.target.value)} options={[{ value: '', label: 'Choose a trainer' }, ...reassignOptions]} /> : <p className="cc-type-body-sm cc-admin-reassignment-empty">No other eligible trainers</p>}
          {reassignError ? <ErrorState message={reassignError} /> : null}
          <label className="cc-auth-field cc-admin-reassignment-field"><span className="cc-type-body-sm cc-auth-label">Reason</span><textarea className="cc-text-input cc-auth-input" rows="3" maxLength="1000" value={reassignReason} onChange={(event) => setReassignReason(event.target.value)} /><span className="cc-type-caption cc-admin-reassignment-counter">{reassignReason.length}/1000</span></label>
          <div className="cc-admin-reassignment-actions"><Button className="cc-admin-reassignment-submit" disabled={!reassignTrainerId || !reassignReason.trim() || actionId === 'reassign' || reassignTrainers.loading || reassignOptions.length === 0} onClick={() => setReassignConfirmOpen(true)}>Reassign trainer</Button></div>
        </div> : null}
      </Card> : null}
      {activeTab === 'matches' ? <Card id="requirement-tab-matches" role="tabpanel" className="cc-page-reveal cc-admin-requirement-matches-card">
        <p className="cc-admin-match-semantics">Category is the score and mandatory-criteria classification. Status is the saved match lifecycle and is separate from requirement assignment.</p>
        {['assigned', 'closed'].includes(status) ? <div className="cc-admin-match-history"><h3 className="cc-type-heading-3">Trainer matches</h3><details>
          <summary>Saved match history ({matches.loading ? '…' : (matches.data?.length || matches.data?.matches?.length || matches.data?.trainers?.length || 0)})</summary>
          <div className="cc-admin-match-history-body"><MatchPanel loading={matches.loading} error={matches.error} data={matches.data} assignedTrainer={assignedTrainer} canManage={false} canSelect={false} showActions={false} showHeading={false} hideActionColumn /></div>
        </details></div> : <MatchPanel
          loading={matches.loading}
          error={matches.error}
          data={matches.data}
          canManage
          canSelect={status === 'open'}
          selectingId={actionId}
          assignedTrainer={assignedTrainer}
          onShortlist={(trainerId) => runMatchAction(trainerId, () => updateTrainerMatchStatus(requirementId, trainerId, 'shortlisted'))}
          onSelect={(trainerId) => {
            if (window.confirm('Select this trainer for the requirement?')) return runMatchAction(trainerId, () => selectTrainer(requirementId, trainerId), true)
            return undefined
          }}
        />}
      </Card> : null}
      <ConfirmDialog
        isOpen={closeDialogOpen}
        title="Close training requirement?"
        message="Close this requirement? This action can't be reopened and will prevent further trainer matching and selection."
        confirmLabel="Close requirement"
        submitting={actionId === 'requirement'}
        onCancel={() => { if (actionId !== 'requirement') setCloseDialogOpen(false) }}
        onConfirm={confirmClose}
      />
      <ConfirmDialog
        isOpen={reassignConfirmOpen}
        title="Reassign trainer?"
        message={`Reassign this requirement to the selected trainer? Reason: ${reassignReason.trim()}${lowScoreWarning}`}
        confirmLabel="Reassign trainer"
        submitting={actionId === 'reassign'}
        onCancel={() => { if (actionId !== 'reassign') setReassignConfirmOpen(false) }}
        onConfirm={confirmReassignment}
      />
    </div>}
  </AdminPageShell>
}

export default AdminRequirementDetailsPage
