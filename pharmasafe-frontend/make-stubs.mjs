import fs from "fs";
import path from "path";

const folders = [
  "src/api", "src/types", "src/context",
  "src/components/layout", "src/components/patients",
  "src/components/prescriptions", "src/components/medications",
  "src/pages/landing", "src/pages/auth", "src/pages/dashboard",
  "src/pages/patients/tabs", "src/pages/medications",
];
folders.forEach((f) => fs.mkdirSync(f, { recursive: true }));

const pages = {
  "src/pages/landing/LandingPage.tsx": "LandingPage",
  "src/pages/auth/LoginPage.tsx": "LoginPage",
  "src/pages/auth/RegisterPage.tsx": "RegisterPage",
  "src/pages/dashboard/DashboardPage.tsx": "DashboardPage",
  "src/pages/patients/PatientsListPage.tsx": "PatientsListPage",
  "src/pages/patients/PatientProfilePage.tsx": "PatientProfilePage",
  "src/pages/patients/NewPrescriptionPage.tsx": "NewPrescriptionPage",
  "src/pages/medications/MedicationsCatalogPage.tsx": "MedicationsCatalogPage",
};
for (const [file, name] of Object.entries(pages)) {
  if (!fs.existsSync(file))
    fs.writeFileSync(file, `export default function ${name}() {\n  return <div className="p-6">${name} (placeholder)</div>;\n}\n`);
}

const layout = "src/components/layout/AppLayout.tsx";
if (!fs.existsSync(layout))
  fs.writeFileSync(layout, `import { Outlet } from "react-router-dom";\nexport default function AppLayout() {\n  return <div><Outlet /></div>;\n}\n`);

console.log("Folders and placeholders ready.");