import { Navigate, Route, Routes } from 'react-router-dom'
import AccountPage from '../pages/account/AccountPage.jsx'
import AccountStatusPage from '../pages/account/AccountStatusPage.jsx'
import NotificationsPage from '../pages/account/NotificationsPage.jsx'
import ChangePasswordPage from '../pages/auth/ChangePasswordPage.jsx'
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage.jsx'
import LoginPage from '../pages/auth/LoginPage.jsx'
import RegisterPage from '../pages/auth/RegisterPage.jsx'
import ResendVerificationPage from '../pages/auth/ResendVerificationPage.jsx'
import ResetPasswordPage from '../pages/auth/ResetPasswordPage.jsx'
import VerifyEmailPage from '../pages/auth/VerifyEmailPage.jsx'
import AdminDashboardPage from '../pages/admin/AdminDashboardPage.jsx'
import AdminOperationsPage from '../pages/admin/AdminOperationsPage.jsx'
import AdminRequirementDetailsPage from '../pages/admin/AdminRequirementDetailsPage.jsx'
import TrainerWorkspacePage from '../pages/trainer/TrainerWorkspacePage.jsx'
import TrainerAssessmentPage from '../pages/trainer/TrainerAssessmentPage.jsx'
import TrainerCourseFeedbackPage from '../pages/trainer/TrainerCourseFeedbackPage.jsx'
import TrainerAnnouncementsPage from '../pages/trainer/TrainerAnnouncementsPage.jsx'
import OAuthCallbackPage from '../pages/auth/OAuthCallbackPage.jsx'
import TraineeAnnouncementsPage from '../pages/trainee/TraineeAnnouncementsPage.jsx'
import TraineeDashboardPage from '../pages/trainee/TraineeDashboardPage.jsx'
import TraineeCourseDetailsPage from '../pages/trainee/TraineeCourseDetailsPage.jsx'
import TraineeCoursesPage from '../pages/trainee/TraineeCoursesPage.jsx'
import TraineeEnrollmentsPage from '../pages/trainee/TraineeEnrollmentsPage.jsx'
import TraineeProfilePage from '../pages/trainee/TraineeProfilePage.jsx'
import TraineeLearningPage from '../pages/trainee/TraineeLearningPage.jsx'
import TraineeAssessmentsPage from '../pages/trainee/TraineeAssessmentsPage.jsx'
import TraineeAssessmentAttemptPage from '../pages/trainee/TraineeAssessmentAttemptPage.jsx'
import TraineeCertificatesPage from '../pages/trainee/TraineeCertificatesPage.jsx'
import TraineeFeedbackPage from '../pages/trainee/TraineeFeedbackPage.jsx'
import AchievementsPage from '../pages/public/AchievementsPage.jsx'
import PublicHomePage from '../pages/public/PublicHomePage.jsx'
import AppShell from '../components/layout/AppShell.jsx'
import ApplicationLayout from '../components/layout/ApplicationLayout.jsx'
import PublicLayout from '../components/layout/PublicLayout.jsx'
import { GuestOnlyRoute, ProtectedRoute, RoleRoute } from '../components/routing/RouteGuards.jsx'

const AppRouter = () => {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
        <Route element={<PublicLayout />}>
          <Route path="/" element={<PublicHomePage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
        </Route>
        <Route element={<GuestOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/resend-verification" element={<ResendVerificationPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<ApplicationLayout />}>
            <Route path="/account" element={<AccountPage />} />
            <Route path="/account/change-password" element={<ChangePasswordPage />} />
            <Route path="/account/pending-approval" element={<AccountStatusPage />} />
            <Route path="/account/rejected" element={<AccountStatusPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route element={<RoleRoute role="admin" />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/reports" element={<AdminOperationsPage operation="reports" />} />
              <Route path="/admin/announcements" element={<AdminOperationsPage operation="announcements" />} />
              <Route path="/admin/cleanup" element={<AdminOperationsPage operation="cleanup" />} />
              <Route path="/admin/achievements" element={<AdminOperationsPage operation="achievements" />} />
              <Route path="/admin/requirements/:requirementId" element={<AdminRequirementDetailsPage />} />
              <Route path="/admin/:section" element={<AdminDashboardPage />} />
            </Route>
            <Route element={<RoleRoute role="trainer" />}>
              <Route path="/trainer/profile" element={<TrainerWorkspacePage initialView="profile" />} />
            </Route>
            <Route element={<RoleRoute role="trainer" requireApprovedTrainer />}>
              <Route path="/trainer" element={<TrainerWorkspacePage initialView="dashboard" />} />
              <Route path="/trainer/courses" element={<TrainerWorkspacePage initialView="courses" />} />
              <Route path="/trainer/requirements" element={<TrainerWorkspacePage initialView="requirements" />} />
              <Route path="/trainer/course/:courseId" element={<TrainerWorkspacePage initialView="course" />} />
              <Route path="/trainer/course/:courseId/assessments/new" element={<TrainerAssessmentPage />} />
              <Route path="/trainer/course/:courseId/assessments/:assessmentId/edit" element={<TrainerAssessmentPage />} />
              <Route path="/trainer/course/:courseId/monitoring" element={<TrainerWorkspacePage initialView="monitoring" />} />
              <Route path="/trainer/course/:courseId/feedback" element={<TrainerCourseFeedbackPage />} />
              <Route path="/trainer/announcements" element={<TrainerAnnouncementsPage />} />
              <Route path="/trainer/announcements/:announcementId" element={<TrainerAnnouncementsPage />} />
            </Route>
            <Route element={<RoleRoute role="trainee" />}>
              <Route path="/trainee" element={<TraineeDashboardPage />} />
              <Route path="/trainee/courses" element={<TraineeCoursesPage />} />
              <Route path="/trainee/courses/:courseId/learn" element={<TraineeLearningPage />} />
              <Route path="/trainee/courses/:courseId/assessments" element={<TraineeAssessmentsPage />} />
              <Route path="/trainee/courses/:courseId/assessments/:assessmentId" element={<TraineeAssessmentAttemptPage />} />
              <Route path="/trainee/courses/:courseId" element={<TraineeCourseDetailsPage />} />
              <Route path="/trainee/enrollments" element={<TraineeEnrollmentsPage />} />
              <Route path="/trainee/certificates" element={<TraineeCertificatesPage />} />
              <Route path="/trainee/feedback" element={<TraineeFeedbackPage />} />
              <Route path="/trainee/announcements" element={<TraineeAnnouncementsPage />} />
              <Route path="/trainee/announcements/:announcementId" element={<TraineeAnnouncementsPage />} />
              <Route path="/trainee/profile" element={<TraineeProfilePage />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default AppRouter
