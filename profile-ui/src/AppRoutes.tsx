import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import LayoutRoute, { PageSkeleton } from "./layouts/LayoutRoute";
import ProtectedRoute from "./components/ProtectedRoute";
import HomePage from "./pages/HomePage";
import { routeComponent } from "./lib/routeComponent";
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const AboutPage = routeComponent("/about");
const WorkPage = routeComponent("/work");
const ProjectPage = routeComponent("/work/:slug");
const PrivacyPage = routeComponent("/privacy");
const AccessibilityPage = routeComponent("/accessibility");
const TermsAndConditionsPage = routeComponent("/termsconditions");
const ContactPage = routeComponent("/contact");
const ResumePage = routeComponent("/resume");
const AccountPage = lazy(() => import("./pages/AccountPage"));
const AdminShell = lazy(() => import("./admin/AdminShell"));
const TeamPage = lazy(() => import("./admin/TeamPage"));
const ThemesPage = lazy(() => import("./admin/themes/ThemesPage"));
const AuditPage = lazy(() => import("./admin/AuditPage"));
const SiteHealthPage = lazy(() => import("./admin/health/SiteHealthPage"));
const InviteAcceptPage = lazy(() => import("./admin/InviteAcceptPage"));
const AdminHomePage = lazy(() => import("./admin/AdminHomePage"));
const ContentPage = lazy(() => import("./admin/ContentPage"));
const InboxPage = lazy(() => import("./admin/InboxPage"));
const PeoplePage = lazy(() => import("./admin/PeoplePage"));
import ErrorPage from "./pages/ErrorPage";
import { DEFINED_ROUTES } from "./routes";
import "./styles/pages.css";
// Shared by the prerendered /work pages: eager so they are styled before hydration.
import "./styles/project-page.css";

const AppRoutes = () => {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        {/* Outside the shell: bare callback screen */}
        <Route path={DEFINED_ROUTES.AUTH_CALLBACK} element={<AuthCallback />} />

        {/* Admin: own app shell, outside the public header/footer */}
        <Route
          path={DEFINED_ROUTES.ADMIN}
          element={
            <ProtectedRoute mfa>
              <AdminShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminHomePage />} />
          <Route path="content/*" element={<ContentPage />} />
          <Route path="inbox" element={<InboxPage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="settings/themes" element={<ThemesPage />} />
          <Route path="settings/team" element={<TeamPage />} />
          <Route path="settings/audit" element={<AuditPage />} />
          <Route path="health" element={<SiteHealthPage />} />
          <Route
            path="team"
            element={<Navigate to={DEFINED_ROUTES.ADMIN_TEAM} replace />}
          />
          <Route
            path="audit"
            element={<Navigate to={DEFINED_ROUTES.ADMIN_AUDIT} replace />}
          />
          <Route
            path="inquiries"
            element={<Navigate to={DEFINED_ROUTES.ADMIN_INBOX} replace />}
          />
        </Route>

        <Route element={<LayoutRoute />}>
          {/* Public Routes */}
          <Route path={DEFINED_ROUTES.HOME} element={<HomePage />} />
          <Route path={DEFINED_ROUTES.ABOUT} element={<AboutPage />} />
          <Route path={DEFINED_ROUTES.WORK} element={<WorkPage />} />
          <Route path={DEFINED_ROUTES.WORK_PROJECT} element={<ProjectPage />} />
          <Route path={DEFINED_ROUTES.CONTACT} element={<ContactPage />} />
          <Route path={DEFINED_ROUTES.PRIVACY} element={<PrivacyPage />} />
          <Route
            path={DEFINED_ROUTES.ACCESSIBILITY}
            element={<AccessibilityPage />}
          />
          <Route
            path={DEFINED_ROUTES.TERMS}
            element={<TermsAndConditionsPage />}
          />

          {/* Resume: gated in-page (email code or Auth0), not by ProtectedRoute */}
          <Route path={DEFINED_ROUTES.RESUME} element={<ResumePage />} />

          {/* Protected Routes */}
          <Route
            path={DEFINED_ROUTES.ACCOUNT}
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          {/* Invite acceptance handles its own sign-in so the #token fragment survives. */}
          <Route
            path={DEFINED_ROUTES.ADMIN_INVITE}
            element={<InviteAcceptPage />}
          />
          {/* Catch-all: 404 */}
          <Route
            path="*"
            element={
              <ErrorPage
                code="404"
                message="Page not found"
                redirectPath={DEFINED_ROUTES.HOME}
                autoRedirect={false}
              />
            }
          />
        </Route>
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
