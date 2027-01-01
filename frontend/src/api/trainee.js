import { apiClient } from './client.js'

export const getTraineeDashboard = () => apiClient.get('/api/trainee/dashboard')

export const getTraineeProfile = () => apiClient.get('/api/trainee/profile')

export const updateTraineeProfile = (payload) => apiClient.put('/api/trainee/profile', payload)
export const uploadTraineeProfileImage = (formData) => apiClient.post('/api/trainee/profile/image', formData)
export const removeTraineeProfileImage = () => apiClient.delete('/api/trainee/profile/image')

export const getTraineeCourses = ({ search = '', level = '', page = 1, limit = 10 } = {}) => {
  const params = { page, limit }
  if (search.trim()) params.search = search.trim()
  if (level) params.level = level
  return apiClient.get('/api/trainee/courses', { params })
}

export const getTraineeCourse = (courseId) => apiClient.get(`/api/trainee/courses/${courseId}`)

export const requestCourseEnrollment = (courseId) => apiClient.post(`/api/trainee/courses/${courseId}/enroll`)

export const getMyEnrollments = () => apiClient.get('/api/trainee/my-enrollments')

export const cancelEnrollment = (enrollmentId) => apiClient.patch(`/api/trainee/enrollments/${enrollmentId}/cancel`)

export const getTraineeCourseModules = (courseId) => apiClient.get(`/api/trainee/courses/${courseId}/modules`)

export const getTraineeModuleTopics = (courseId, moduleId) => apiClient.get(`/api/trainee/courses/${courseId}/modules/${moduleId}/topics`)

export const getTraineeTopicResources = (courseId, moduleId, topicId) => apiClient.get(`/api/trainee/courses/${courseId}/modules/${moduleId}/topics/${topicId}/resources`)

export const getTraineeCourseProgress = (courseId) => apiClient.get(`/api/trainee/courses/${courseId}/progress`)
export const getTraineeAllCourseProgress = () => apiClient.get('/api/trainee/my-course-progress')

export const completeTraineeTopic = (topicId) => apiClient.patch(`/api/trainee/topics/${topicId}/complete`)

export const getTraineeCourseAssessments = (courseId) => apiClient.get(`/api/trainee/courses/${courseId}/assessments`)

export const startTraineeAssessment = (assessmentId) => apiClient.post(`/api/trainee/assessments/${assessmentId}/start`)

export const submitTraineeAssessment = (attemptId, answers) => apiClient.post(`/api/trainee/assessment-attempts/${attemptId}/submit`, { answers })

export const getTraineeAssessmentAttempts = (assessmentId) => apiClient.get(`/api/trainee/assessments/${assessmentId}/my-attempts`)

export const getTraineeAssessmentAttemptResult = (attemptId) => apiClient.get(`/api/trainee/assessment-attempts/${attemptId}`)

export const getTraineeCertificates = () => apiClient.get('/api/certificates')

export const generateTraineeCertificate = (courseId) => apiClient.post(`/api/certificates/${courseId}/generate`)

export const downloadTraineeCertificate = (certificateId) => apiClient.get(`/api/certificates/${certificateId}/download`)

export const getTraineeFeedback = () => apiClient.get('/api/feedback/my')

export const submitTraineeFeedback = (courseId, payload) => apiClient.post(`/api/feedback/${courseId}`, payload)
