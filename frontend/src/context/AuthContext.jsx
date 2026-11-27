
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import {
  getCurrentStudent,
  loginStudent,
  registerStudent,
  logoutStudent,
  updateStudentProfile,
  changeStudentPassword,
} from "../services/api";


const AuthContext = createContext(null);


export function AuthProvider({ children }) {
  const [student, setStudent] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);


  // ============================================
  // SESSION RESTORATION
  // AUTHENTICATION THROUGH HTTPONLY COOKIE
  // ============================================

  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      try {
        // Browser automatically sends the HttpOnly cookie.
        const currentStudent = await getCurrentStudent();

        if (isMounted) {
          setStudent(currentStudent);
        }

      } catch (error) {
        if (isMounted) {
          setStudent(null);
        }

      } finally {
        if (isMounted) {
          setAuthLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);


  // ============================================
  // AUTOMATIC LOGOUT ON INVALID AUTHENTICATION
  // ============================================

  useEffect(() => {
    const handleUnauthorized = () => {
      setStudent(null);
    };

    window.addEventListener(
      "auth:unauthorized",
      handleUnauthorized
    );

    return () => {
      window.removeEventListener(
        "auth:unauthorized",
        handleUnauthorized
      );
    };
  }, []);


  // ============================================
  // LOGIN
  // ============================================

  const login = async (email, password) => {
    const data = await loginStudent(email, password);

    setStudent(data);

    return data;
  };


  // ============================================
  // REGISTRATION
  // ============================================

  const register = async (
    fullName,
    email,
    password
  ) => {
    const data = await registerStudent(
      fullName,
      email,
      password
    );

    setStudent(data);

    return data;
  };


  // ============================================
  // UPDATE STUDENT PROFILE
  // ============================================

  const updateProfile = async (fullName) => {
    const updatedStudent = await updateStudentProfile(fullName);

    setStudent(updatedStudent);

    return updatedStudent;
  };


  // ============================================
  // CHANGE STUDENT PASSWORD
  // ============================================

  const changePassword = async (
    currentPassword,
    newPassword
  ) => {
    const response = await changeStudentPassword(
      currentPassword,
      newPassword
    );

    // Backend invalidates existing tokens and clears cookies.
    setStudent(null);

    return response;
  };


  // ============================================
  // LOGOUT
  // ============================================

  const logout = useCallback(async () => {
    try {
      await logoutStudent();
    } finally {
      // Clear frontend authentication state even if
      // the backend request fails.
      setStudent(null);
    }
  }, []);


  // ============================================
  // AUTH CONTEXT PROVIDER
  // ============================================

  return (
    <AuthContext.Provider
      value={{
        student,
        authLoading,
        isAuthenticated: Boolean(student),

        login,
        register,
        logout,

        updateProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}


// ============================================
// CUSTOM AUTH HOOK
// ============================================

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
