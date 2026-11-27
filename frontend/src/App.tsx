import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ConsentBanner } from './components/ConsentBanner';
import { OfflineBanner, PWAUpdateToast } from './components/PWAControls';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute, RoleRoute } from './routes/Guards';

// Public Pages
import { LandingPage } from './pages/public/LandingPage';
import { EventsListPage } from './pages/public/EventsListPage';
import { EventDetailPage } from './pages/public/EventDetailPage';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/public/ResetPasswordPage';
import { CertificateVerifyPage } from './pages/public/CertificateVerifyPage';
import { NotFoundPage } from './pages/public/NotFoundPage';

// Student Pages
import { StudentHomePage } from './pages/student/StudentHomePage';
import { MyTicketsPage } from './pages/student/MyTicketsPage';
import { NotificationsPage } from './pages/student/NotificationsPage';
import { ProfilePage } from './pages/student/ProfilePage';
import { PrivacySettingsPage } from './pages/student/PrivacySettingsPage';

// Admin Pages
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { EventFormPage } from './pages/admin/EventFormPage';
import { ManageEventsPage } from './pages/admin/ManageEventsPage';
import { EventAttendeesPage } from './pages/admin/EventAttendeesPage';
import { QrCheckInPage } from './pages/admin/QrCheckInPage';
import { AnnouncementsPage } from './pages/admin/AnnouncementsPage';
import { DeveloperPortalPage } from './pages/admin/DeveloperPortalPage';

// Super Admin Pages
import { SuperAdminUsersPage } from './pages/superadmin/SuperAdminUsersPage';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col bg-[#F8F9FC] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 transition-colors">
            <OfflineBanner />
            <SeasonalOverlay />
            <Navbar />

            <main className="flex-1">
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/events" element={<EventsListPage />} />
                <Route path="/events/:slug" element={<EventDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
                <Route path="/verify" element={<CertificateVerifyPage />} />
                <Route path="/verify/:code" element={<CertificateVerifyPage />} />

                {/* Student Routes */}
                <Route
                  path="/student/home"
                  element={
                    <RoleRoute allowedRoles={['student']}>
                      <StudentHomePage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/student/tickets"
                  element={
                    <RoleRoute allowedRoles={['student']}>
                      <MyTicketsPage />
                    </RoleRoute>
                  }
                />

                {/* Authenticated Shared Routes (Notifications & Profile) */}
                <Route
                  path="/student/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/privacy"
                  element={
                    <ProtectedRoute>
                      <PrivacySettingsPage />
                    </ProtectedRoute>
                  }
                />

                {/* Admin / Organizer Routes */}
                <Route
                  path="/admin/dashboard"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <AdminDashboardPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/events"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <ManageEventsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/events/new"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <EventFormPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/events/:id/edit"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <EventFormPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/events/:id/attendees"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <EventAttendeesPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/checkin"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <QrCheckInPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/admin/announcements"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <AnnouncementsPage />
                    </RoleRoute>
                  }
                />
                <Route
                  path="/developer"
                  element={
                    <RoleRoute allowedRoles={['admin', 'superadmin']}>
                      <DeveloperPortalPage />
                    </RoleRoute>
                  }
                />

                {/* Super Admin Routes */}
                <Route
                  path="/superadmin/users"
                  element={
                    <RoleRoute allowedRoles={['superadmin']}>
                      <SuperAdminUsersPage />
                    </RoleRoute>
                  }
                />

                {/* 404 Fallback */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>

            <Footer />
            <ConsentBanner />
            <PWAUpdateToast />
            <Toaster
              position="top-right"
              containerStyle={{ top: 76 }}
              toastOptions={{
                duration: 3500,
                className:
                  '!bg-white dark:!bg-slate-900 !text-slate-900 dark:!text-slate-100 !border !border-slate-200 dark:!border-slate-800 !text-sm !shadow-lg',
              }}
            />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
