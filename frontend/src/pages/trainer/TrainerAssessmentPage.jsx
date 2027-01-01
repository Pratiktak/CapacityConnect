
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, Plus, Trash2 } from 'lucide-react'
import {
  createTrainerAssessment,
  getTrainerAssessmentAttempts,
  getTrainerAssessments,
  getTrainerCourses,
  getTrainerModules,
  updateTrainerAssessmentByCoursePath,
} from '../../api/trainer.js'
import { getApiErrorMessage } from '../../api/client.js'
import AdminSelectField from '../../components/admin/AdminSelectField.jsx'
import FormFeedback from '../../components/auth/FormFeedback.jsx'
import Button from '../../components/ui/Button.jsx'
import Card from '../../components/ui/Card.jsx'
import EmptyState from '../../components/ui/EmptyState.jsx'
import ErrorState from '../../components/ui/ErrorState.jsx'
import LoadingState from '../../components/ui/LoadingState.jsx'
import PageHeader from '../../components/ui/PageHeader.jsx'
import usePageMotion from '../../hooks/usePageMotion.js'

const idOf = (value) => value?._id || value?.id || value
const listOf = (response) => response?.data?.data || response?.data || []
const emptyQuestion = () => ({ questionText: '', options: ['', ''], correctAnswer: 0, marks: '1' })

const emptyForm = () => ({
  title: '',
  description: '',
  module: '',
  duration: '30',
  passingMarks: '1',
  maxAttempts: '3',
  questions: [emptyQuestion()],
})

const restrictedCourseStatuses = ['submitted', 'approved', 'archived']

const assessmentFormFrom = (assessment) => ({
  title: assessment.title || '',
  description: assessment.description || '',
  module: assessment.module ? String(idOf(assessment.module)) : '',
  duration: String(assessment.duration ?? 30),
  passingMarks: String(assessment.passingMarks ?? 1),
  maxAttempts: String(assessment.maxAttempts ?? 3),
  questions: (assessment.questions || []).map((question) => ({
    questionText: question.questionText || '',
    options: Array.isArray(question.options) ? [...question.options] : ['', ''],
    correctAnswer: Number(question.correctAnswer || 0),
    marks: String(question.marks ?? 1),
  })),
})

const validateAssessment = (form, scoringEditable, totalMarks) => {
  if (form.title.trim().length < 3 || form.title.trim().length > 150) {
    return 'Assessment title must be 3–150 characters.'
  }

  if (form.description.trim().length > 2000) {
    return 'Description cannot exceed 2000 characters.'
  }

  if (!/^\d+$/.test(form.duration) || Number(form.duration) < 1) {
    return 'Duration must be at least 1 minute.'
  }

  if (!/^\d+$/.test(form.maxAttempts) || Number(form.maxAttempts) < 1) {
    return 'Maximum attempts must be at least 1.'
  }

  if (scoringEditable && (!Number.isInteger(totalMarks) || totalMarks < 1)) {
    return 'Question marks must total at least 1.'
  }

  if (
    scoringEditable &&
    (
      !/^\d+$/.test(form.passingMarks) ||
      Number(form.passingMarks) < 1 ||
      Number(form.passingMarks) > totalMarks
    )
  ) {
    return 'Passing marks must be at least 1 and no greater than total marks.'
  }

  if (scoringEditable && (!form.questions.length || form.questions.length > 100)) {
    return 'Add between 1 and 100 questions.'
  }

  if (scoringEditable) {
    for (let index = 0; index < form.questions.length; index += 1) {
      const question = form.questions[index]

      if (!question.questionText.trim() || question.questionText.trim().length > 1000) {
        return `Question ${index + 1}: enter text up to 1000 characters.`
      }

      if (
        question.options.length < 2 ||
        question.options.length > 6 ||
        question.options.some((option) => !option.trim() || option.length > 300)
      ) {
        return `Question ${index + 1}: add 2–6 non-empty options, up to 300 characters each.`
      }

      if (
        !Number.isInteger(Number(question.correctAnswer)) ||
        Number(question.correctAnswer) < 0 ||
        Number(question.correctAnswer) >= question.options.length
      ) {
        return `Question ${index + 1}: choose a correct option.`
      }

      if (!/^\d+$/.test(question.marks) || Number(question.marks) < 1) {
        return `Question ${index + 1}: marks must be a positive whole number.`
      }
    }
  }

  return ''
}

const TrainerAssessmentPage = () => {
  const { courseId, assessmentId } = useParams()
  const navigate = useNavigate()
  const isEditing = Boolean(assessmentId)

  const requestIdRef = useRef(0)
  const baselineRef = useRef('')
  const titleInputRef = useRef(null)
  const motionRef = useRef(null)

  const [pageState, setPageState] = useState({
    loading: true,
    error: '',
    notFound: false,
    course: null,
    modules: [],
    assessment: null,
  })

  const [form, setForm] = useState(null)
  const [attemptCount, setAttemptCount] = useState(undefined)
  const [attemptCountError, setAttemptCountError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current

    setPageState({
      loading: true,
      error: '',
      notFound: false,
      course: null,
      modules: [],
      assessment: null,
    })

    setForm(null)
    setFormError('')
    setAttemptCount(undefined)
    setAttemptCountError('')

    try {
      const [coursesResponse, modulesResponse, assessmentsResponse] = await Promise.all([
        getTrainerCourses(),
        getTrainerModules(courseId),
        getTrainerAssessments(courseId),
      ])

      if (requestId !== requestIdRef.current) return

      const course = listOf(coursesResponse).find(
        (item) => String(idOf(item)) === String(courseId),
      )

      const modules = listOf(modulesResponse)
      const assessments = listOf(assessmentsResponse)

      const assessment = isEditing
        ? assessments.find((item) => String(idOf(item)) === String(assessmentId))
        : null

      if (!course || (isEditing && !assessment)) {
        setPageState({
          loading: false,
          error: '',
          notFound: true,
          course: course || null,
          modules,
          assessment: null,
        })
        return
      }

      let count
      let countError = ''

      if (isEditing) {
        try {
          const response = await getTrainerAssessmentAttempts(
            courseId,
            assessmentId,
            { page: 1, limit: 1 },
          )

          count = Number(response.data?.count ?? 0)
        } catch (error) {
          countError = getApiErrorMessage(error)
        }
      }

      if (requestId !== requestIdRef.current) return

      const initialForm = isEditing ? assessmentFormFrom(assessment) : emptyForm()

      baselineRef.current = JSON.stringify(initialForm)

      setForm(initialForm)
      setAttemptCount(count)
      setAttemptCountError(countError)

      setPageState({
        loading: false,
        error: '',
        notFound: false,
        course,
        modules,
        assessment,
      })
    } catch (error) {
      if (requestId !== requestIdRef.current) return

      setPageState({
        loading: false,
        error: getApiErrorMessage(error),
        notFound: false,
        course: null,
        modules: [],
        assessment: null,
      })
    }
  }, [assessmentId, courseId, isEditing])

  useEffect(() => {
    load()

    return () => {
      requestIdRef.current += 1
    }
  }, [load])

  const formReady = Boolean(form)

  useEffect(() => {
    if (!pageState.loading && formReady) {
      titleInputRef.current?.focus()
    }
  }, [formReady, pageState.loading])

  const isDirty = Boolean(form) && baselineRef.current !== JSON.stringify(form)

  useEffect(() => {
    if (!isDirty) return undefined

    const warnBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }

    const warnBeforeNavigation = (event) => {
      if (saving) {
        event.preventDefault()
        event.stopPropagation()
        return
      }

      const anchor = event.target instanceof Element
        ? event.target.closest('a[href]')
        : null

      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) {
        return
      }

      if (window.confirm('You have unsaved assessment changes. Leave without saving?')) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
    }

    window.addEventListener('beforeunload', warnBeforeUnload)
    document.addEventListener('click', warnBeforeNavigation, true)

    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload)
      document.removeEventListener('click', warnBeforeNavigation, true)
    }
  }, [isDirty, saving])

  const totalMarks = useMemo(
    () => form?.questions.reduce(
      (sum, question) => sum + (Number.parseInt(question.marks, 10) || 0),
      0,
    ) || 0,
    [form],
  )

  const course = pageState.course
  const attemptsKnown = attemptCount !== undefined && !attemptCountError
  const hasAttempts = attemptCount > 0

  const scoringEditable = !isEditing ||
    (course?.status !== 'published' && attemptsKnown && !hasAttempts)

  const courseCanCreate = course?.status !== 'archived'
  const courseCanEdit = course && !restrictedCourseStatuses.includes(course.status)
  const coursePath = `/trainer/course/${courseId}`

  usePageMotion({
    rootRef: motionRef,
    isReady: !pageState.loading &&
      !pageState.error &&
      !pageState.notFound &&
      Boolean(course && form),
    replayOnReady: false,
  })

  const navigateBack = () => {
    if (saving) return

    if (isDirty && !window.confirm('You have unsaved assessment changes. Leave without saving?')) {
      return
    }

    navigate(coursePath)
  }

  const updateForm = (updates) => {
    setForm((current) => ({
      ...current,
      ...(typeof updates === 'function' ? updates(current) : updates),
    }))
  }

  const updateQuestion = (index, updates) => {
    updateForm((current) => ({
      questions: current.questions.map((question, questionIndex) => (
        questionIndex === index
          ? { ...question, ...updates }
          : question
      )),
    }))
  }

  const submitAssessment = async (event) => {
    event.preventDefault()

    if (!form || !course) return

    const validationError = validateAssessment(form, scoringEditable, totalMarks)

    if (validationError) {
      setFormError(validationError)
      return
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      duration: Number(form.duration),
      maxAttempts: Number(form.maxAttempts),

      ...(scoringEditable ? {
        module: form.module || null,
        questions: form.questions.map((question) => ({
          questionText: question.questionText.trim(),
          options: question.options.map((option) => option.trim()),
          correctAnswer: Number(question.correctAnswer),
          marks: Number(question.marks),
        })),
        totalMarks,
        passingMarks: Number(form.passingMarks),
      } : {}),

      ...(!isEditing ? { isRequired: true } : {}),
    }

    setSaving(true)
    setFormError('')

    try {
      const response = isEditing
        ? await updateTrainerAssessmentByCoursePath(assessmentId, payload)
        : await createTrainerAssessment(courseId, payload)

      const saved = response.data?.data

      if (!saved?._id) {
        throw new Error('The assessment was not returned by the server.')
      }

      baselineRef.current = JSON.stringify(form)

      navigate(coursePath, {
        replace: true,
        state: {
          assessmentSuccess: isEditing
            ? 'Assessment updated successfully.'
            : 'Assessment created successfully.',
        },
      })
    } catch (error) {
      setFormError(getApiErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  // Use the React icon component instead of raw SVG attributes.
  const backLink = (
    <Link className="cc-trainer-course-back" to={coursePath}>
      <ChevronLeft size={18} aria-hidden="true" />
      Back to course
    </Link>
  )

  if (pageState.loading) {
    return (
      <div className="cc-page-stack cc-trainer-assessment-page-root">
        {backLink}
        <LoadingState label="Loading assessment…" />
      </div>
    )
  }

  if (pageState.error) {
    return (
      <div className="cc-page-stack cc-trainer-assessment-page-root">
        {backLink}
        <ErrorState message={pageState.error} onRetry={load} />
      </div>
    )
  }

  if (pageState.notFound) {
    return (
      <div className="cc-page-stack cc-trainer-assessment-page-root">
        {backLink}
        <EmptyState
          title={isEditing ? 'Assessment not found.' : 'Course not found.'}
          description="It may have been removed or is not available in your workspace."
        />
      </div>
    )
  }

  if (isEditing && !courseCanEdit) {
    return (
      <div className="cc-page-stack cc-trainer-assessment-page-root">
        {backLink}
        <ErrorState message={`Assessments cannot be edited while this course is ${course.status}.`} />
      </div>
    )
  }

  if (!isEditing && !courseCanCreate) {
    return (
      <div className="cc-page-stack cc-trainer-assessment-page-root">
        {backLink}
        <ErrorState message="Assessments cannot be added to an archived course." />
      </div>
    )
  }

  if (!form || !course) {
    return (
      <div className="cc-page-stack cc-trainer-assessment-page-root">
        {backLink}
        <LoadingState label="Loading assessment…" />
      </div>
    )
  }

  return (
    <div ref={motionRef} className="cc-page-stack cc-trainer-assessment-page-root">
      <div className="cc-page-stack cc-page-reveal">
        {backLink}

        <PageHeader
          title={isEditing ? 'Edit assessment' : 'Create assessment'}
          description={course.title}
        />

        {isEditing && !scoringEditable ? (
          <p className="cc-trainer-content-hint cc-trainer-assessment-lock-note">
            {course.status === 'published'
              ? 'Published courses allow only title, description, duration, and attempts to change here.'
              : attemptsKnown
                ? 'Questions, module, and scoring are locked because attempts already exist.'
                : `Questions, module, and scoring are unavailable until attempt history is verified. ${attemptCountError}`}
          </p>
        ) : null}

        <form className="cc-trainer-assessment-page-form" onSubmit={submitAssessment}>
        <fieldset className="cc-trainer-assessment-fieldset" disabled={saving}>
          <Card className="cc-trainer-assessment-page-card">
            <h2>Details</h2>

            <label className="cc-trainer-content-field cc-trainer-assessment-wide">
              <span>Title</span>
              <input
                ref={titleInputRef}
                id="trainer-assessment-title"
                value={form.title}
                maxLength={150}
                onChange={(event) => updateForm({ title: event.target.value })}
              />
            </label>

            <label className="cc-trainer-content-field cc-trainer-assessment-wide">
              <span>Description</span>
              <textarea
                rows="3"
                maxLength={2000}
                value={form.description}
                onChange={(event) => updateForm({ description: event.target.value })}
              />
            </label>

            <div className="cc-trainer-assessment-config-grid">
              <AdminSelectField
                id="trainer-assessment-module"
                label="Module (optional)"
                value={form.module}
                disabled={!scoringEditable}
                onChange={(event) => updateForm({ module: event.target.value })}
                options={[
                  { value: '', label: 'Course-level assessment' },
                  ...pageState.modules.map((module) => ({
                    value: String(idOf(module)),
                    label: module.title,
                  })),
                ]}
              />

              <label className="cc-trainer-content-field">
                <span>Duration (minutes)</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.duration}
                  onChange={(event) => updateForm({ duration: event.target.value })}
                />
              </label>

              <label className="cc-trainer-content-field">
                <span>Maximum attempts</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.maxAttempts}
                  onChange={(event) => updateForm({ maxAttempts: event.target.value })}
                />
              </label>

              <label className="cc-trainer-content-field">
                <span>Passing marks</span>
                <input
                  type="number"
                  min="1"
                  max={totalMarks || undefined}
                  step="1"
                  disabled={!scoringEditable}
                  value={form.passingMarks}
                  onChange={(event) => updateForm({ passingMarks: event.target.value })}
                />
              </label>
            </div>

            <div className="cc-trainer-assessment-total" aria-live="polite">
              <span>Total marks</span>
              <strong>{totalMarks}</strong>
            </div>
          </Card>

          <Card className="cc-trainer-assessment-page-card cc-trainer-assessment-page-questions">
            <div className="cc-trainer-assessment-page-section-heading">
              <h2>Questions ({form.questions.length})</h2>
            </div>

            {scoringEditable ? (
              <>
                <div className="cc-trainer-assessment-question-list">
                  {form.questions.map((question, questionIndex) => (
                    <article
                      className="cc-trainer-assessment-question"
                      key={`question-${questionIndex}`}
                    >
                      <div className="cc-trainer-content-subheading cc-trainer-assessment-question-heading">
                        <h3>Question {questionIndex + 1}</h3>

                        <div className="cc-trainer-assessment-question-header-actions">
                          <label className="cc-trainer-content-field cc-trainer-assessment-marks">
                            <span>Marks</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={question.marks}
                              onChange={(event) => updateQuestion(questionIndex, {
                                marks: event.target.value,
                              })}
                            />
                          </label>

                          <Button
                            variant="utility"
                            className="cc-trainer-assessment-compact-button cc-trainer-content-delete"
                            disabled={form.questions.length <= 1}
                            aria-label={`Remove question ${questionIndex + 1}`}
                            title={form.questions.length <= 1
                              ? 'At least one question is required'
                              : 'Remove question'}
                            onClick={() => updateForm((current) => ({
                              questions: current.questions.filter(
                                (_, index) => index !== questionIndex,
                              ),
                            }))}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                            Remove
                          </Button>
                        </div>
                      </div>

                      <label className="cc-trainer-content-field">
                        <span>Question text</span>
                        <textarea
                          rows="2"
                          maxLength={1000}
                          value={question.questionText}
                          onChange={(event) => updateQuestion(questionIndex, {
                            questionText: event.target.value,
                          })}
                          placeholder="Enter your question"
                        />
                      </label>

                      <div className="cc-trainer-assessment-options">
                        <span className="cc-trainer-content-label">
                          Options (tick the correct answer)
                        </span>

                        {question.options.map((option, optionIndex) => {
                          const isCorrect = Number(question.correctAnswer) === optionIndex

                          return (
                            <div
                              className={`cc-trainer-assessment-option${isCorrect ? ' is-correct' : ''}`}
                              key={`option-${questionIndex}-${optionIndex}`}
                            >
                              <span className="cc-trainer-assessment-correct-control">
                                <input
                                  type="radio"
                                  name={`assessment-${assessmentId || 'new'}-question-${questionIndex}-correct`}
                                  aria-label={`Mark option ${optionIndex + 1} as correct for question ${questionIndex + 1}`}
                                  title="Mark as correct"
                                  checked={isCorrect}
                                  onChange={() => updateQuestion(questionIndex, {
                                    correctAnswer: optionIndex,
                                  })}
                                />
                                <Check size={15} aria-hidden="true" />
                              </span>

                              <div className="cc-trainer-assessment-option-input">
                                <input
                                  aria-label={`Option ${optionIndex + 1} for question ${questionIndex + 1}`}
                                  maxLength={300}
                                  placeholder={`Option ${optionIndex + 1}`}
                                  value={option}
                                  onChange={(event) => updateQuestion(questionIndex, {
                                    options: question.options.map((value, index) => (
                                      index === optionIndex ? event.target.value : value
                                    )),
                                  })}
                                />
                              </div>

                              <Button
                                variant="icon"
                                className="cc-trainer-assessment-option-remove"
                                aria-label={`Remove option ${optionIndex + 1} from question ${questionIndex + 1}`}
                                title={question.options.length <= 2
                                  ? 'At least two options are required'
                                  : 'Remove option'}
                                disabled={question.options.length <= 2}
                                onClick={() => updateQuestion(questionIndex, {
                                  options: question.options.filter(
                                    (_, index) => index !== optionIndex,
                                  ),
                                  correctAnswer: Number(question.correctAnswer) >= question.options.length - 1
                                    ? question.options.length - 2
                                    : Number(question.correctAnswer) > optionIndex
                                      ? Number(question.correctAnswer) - 1
                                      : Number(question.correctAnswer),
                                })}
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </Button>
                            </div>
                          )
                        })}

                        <Button
                          variant="secondary"
                          className="cc-trainer-assessment-compact-button cc-trainer-assessment-add-option"
                          disabled={question.options.length >= 6}
                          onClick={() => updateQuestion(questionIndex, {
                            options: [...question.options, ''],
                          })}
                        >
                          <Plus size={16} aria-hidden="true" />
                          Add option
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>

                <Button
                  variant="secondary"
                  className="cc-trainer-assessment-compact-button cc-trainer-assessment-add-question"
                  disabled={saving || form.questions.length >= 100}
                  onClick={() => updateForm((current) => ({
                    questions: [...current.questions, emptyQuestion()],
                  }))}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add question
                </Button>

                {form.questions.length >= 100 ? (
                  <p className="cc-trainer-content-hint">
                    The maximum of 100 questions has been reached.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="cc-trainer-content-hint">
                Question and scoring details are read-only for this assessment.
              </p>
            )}
          </Card>
        </fieldset>

        <FormFeedback error={formError} />

        <div className="cc-trainer-assessment-page-actions">
          <div className="cc-trainer-assessment-page-actions-right">
            <Button
              variant="secondary"
              disabled={saving}
              onClick={navigateBack}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={saving}>
              {saving
                ? 'Saving…'
                : isEditing
                  ? 'Save assessment'
                  : 'Create assessment'}
            </Button>
          </div>
        </div>
        </form>
      </div>
    </div>
  )
}

export default TrainerAssessmentPage
