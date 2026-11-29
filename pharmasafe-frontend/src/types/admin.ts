import type { UserRole } from "./index";

export interface AdminUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface AuditEntry {
  id: number;
  created_at: string;
  user_id: number | null;
  user_role: string | null;
  action: string;
  path: string | null;
  status_code: number | null;
  ip: string | null;
}