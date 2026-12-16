import React, { createContext, useContext, useEffect, useState } from "react";
import { Role, isSecretaryRole, visibleMenuItems } from "./constants";
import { useNavigate, useLocation } from "react-router-dom";

const LEGACY_ROLES: Record<string, Role> = {
  ADMIN: "SYSTEM_ADMIN",
  DEP_SURGERY: "SECRETARY_SURGERY",
  DEP_INTERNAL: "SECRETARY_INTERNAL",
  SYSTEM_ADMIN: "SYSTEM_ADMIN",
  INSURANCE_ADMIN: "INSURANCE_ADMIN",
  SECRETARY_SURGERY: "SECRETARY_SURGERY",
  SECRETARY_INTERNAL: "SECRETARY_INTERNAL",
};

export function normalizeStoredRole(raw: string | null): Role {
  if (!raw) return "SYSTEM_ADMIN";
  return LEGACY_ROLES[raw] ?? "SYSTEM_ADMIN";
}

export const ROLE_USER_NAMES: Record<Role, string> = {
  SYSTEM_ADMIN: "赖礼尊",
  INSURANCE_ADMIN: "陈磊",
  SECRETARY_SURGERY: "江昊",
  SECRETARY_INTERNAL: "王芳",
};

export function getCurrentUserName(): string {
  try {
    const savedName = localStorage.getItem("currentUserName");
    if (savedName) return savedName;
    const currentRole = normalizeStoredRole(localStorage.getItem("currentRole"));
    return ROLE_USER_NAMES[currentRole] || "赖礼尊";
  } catch (e) {
    return "赖礼尊";
  }
}

function readInitialRole(): Role {
  const raw = localStorage.getItem("currentRole");
  const role = normalizeStoredRole(raw);
  if (raw !== role) localStorage.setItem("currentRole", role);
  return role;
}

interface UserContextType {
  role: Role;
  userName: string;
  setRole: (role: Role) => void;
  setUserName: (name: string) => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

function redirectForRole(role: Role, pathname: string, navigate: (path: string) => void) {
  const onFill = pathname.startsWith("/task-fill-report");
  if (role === "INSURANCE_ADMIN" && onFill) {
    navigate("/data-review/index");
    return;
  }
  if (isSecretaryRole(role)) {
    if (pathname.startsWith("/knowledge")) {
      navigate("/task-fill-report/departments/index");
      return;
    }
    const allowed = onFill || pathname.startsWith("/operateIns");
    if (!allowed) navigate("/task-fill-report/departments/index");
    return;
  }
  const matchesPath = (menuPath?: string) =>
    !!menuPath && pathname.startsWith(menuPath.replace("/index", ""));
  const currentMenu = visibleMenuItems.find((menu) => {
    if (matchesPath(menu.path)) return true;
    const children = "children" in menu ? menu.children : undefined;
    return !!children?.some((child) => matchesPath(child.path));
  });
  if (currentMenu && !currentMenu.roles.includes(role)) {
    navigate("/data-review/index");
  }
}

export const UserProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRoleState] = useState<Role>(() => readInitialRole());
  const [userName, setUserNameState] = useState<string>(() => getCurrentUserName());

  useEffect(() => {
    redirectForRole(role, location.pathname, navigate);
  }, [role, location.pathname]);

  const setUserName = (name: string) => {
    setUserNameState(name);
    localStorage.setItem("currentUserName", name);
  };

  const setRole = (newRole: Role) => {
    setRoleState(newRole);
    localStorage.setItem("currentRole", newRole);
    if (!localStorage.getItem("currentUserName")) {
      setUserNameState(ROLE_USER_NAMES[newRole] || "赖礼尊");
    }
    redirectForRole(newRole, location.pathname, navigate);
  };

  return (
    <UserContext.Provider value={{ role, userName, setRole, setUserName }}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};
