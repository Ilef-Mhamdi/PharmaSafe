import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import LandingPage from "./pages/landing/LandingPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { DashboardPage } from "./pages/dashboard/DashboardPage";
import PatientsListPage from "./pages/patients/PatientsListPage";
import PatientProfilePage from "./pages/patients/PatientProfilePage";
import NewPrescriptionPage from "./pages/patients/NewPrescriptionPage";
import { MedicationsCatalogPage } from "./components/medications/MedicationsCatalogPage";
import ReconciliationPage from "./pages/patients/ReconciliationPage";
import UsersPage from "./pages/admin/UsersPage";
import AuditLogPage from "./pages/admin/AuditLogPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/patients" element={<PatientsListPage />} />
              <Route path="/patients/:id" element={<PatientProfilePage />} />
              <Route path="/patients/:id/reconcile" element={<ReconciliationPage />} />
              {/* writers only: researchers are read-only */}
              <Route element={<ProtectedRoute roles={["administrator", "pharmacist"]} />}>
                <Route
                  path="/patients/:id/prescriptions/new"
                  element={<NewPrescriptionPage />}
                />
              </Route>
              <Route
                path="/medications"
                element={<MedicationsCatalogPage />}
              />

              {/* administrators only */}
              <Route element={<ProtectedRoute roles={["administrator"]} />}>
                <Route path="/admin/users" element={<UsersPage />} />
                <Route path="/admin/audit" element={<AuditLogPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}