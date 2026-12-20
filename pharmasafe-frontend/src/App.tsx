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
import ResearchPage from "./pages/research/ResearchPage";
import GraphPage from "./pages/graph/GraphPage"; // NEW
import PillRecognitionPage from "./pages/pills/PillRecognitionPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          {/* Only the very first account can self-register (becomes administrator). */}
          <Route path="/register" element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/medications" element={<MedicationsCatalogPage />} />
              {/* knowledge graph: reference data, every role may read it */}
              <Route path="/graph" element={<GraphPage />} /> {/* NEW */}

              {/* pharmacists and administrators only: patient data */}
              <Route element={<ProtectedRoute roles={["administrator", "pharmacist"]} />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/patients" element={<PatientsListPage />} />
                <Route path="/patients/:id" element={<PatientProfilePage />} />
                <Route path="/patients/:id/reconcile" element={<ReconciliationPage />} />
                <Route path="/patients/:id/prescriptions/new" element={<NewPrescriptionPage />} />
                <Route path="/pill-recognition" element={<PillRecognitionPage />} />
              </Route>

              {/* researchers and administrators */}
              <Route element={<ProtectedRoute roles={["researcher", "administrator"]} />}>
                <Route path="/research" element={<ResearchPage />} />
              </Route>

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