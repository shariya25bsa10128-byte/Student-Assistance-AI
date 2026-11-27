
import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Sidebar from "./components/Sidebar";

import Dashboard from "./pages/Dashboard";
import Chat from "./pages/Chat";
import Documents from "./pages/Documents";
import PracticeQuiz from "./pages/PracticeQuiz";
import QuizHistory from "./pages/QuizHistory";
import Planner from "./pages/Planner";
import Flashcards from "./pages/Flashcards";
import Login from "./pages/Login";
import Register from "./pages/Register";

import { AuthProvider, useAuth } from "./context/AuthContext";
import { checkBackend } from "./services/api";
import Settings from "./pages/Settings";


function Placeholder({ title }) {
  return (
    <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-8">
      <h1 className="text-2xl font-bold text-[#344B3B]">
        {title}
      </h1>
      <p className="mt-3 text-[#85877D]">
        This section is coming soon.
      </p>
    </div>
  );
}


function ProtectedRoute({ children }) {
  const { student, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F4F1E9] flex items-center justify-center">
        <p className="text-[#526B55] font-medium">
          Restoring your session...
        </p>
      </div>
    );
  }

  return student ? children : <Navigate to="/login" replace />;
}


function GuestRoute({ children }) {
  const { student, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F4F1E9] flex items-center justify-center">
        <p className="text-[#526B55] font-medium">
          Loading...
        </p>
      </div>
    );
  }

  return student ? <Navigate to="/" replace /> : children;
}


function AppContent() {
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const { student } = useAuth();

  useEffect(() => {
    let active = true;

    const connectBackend = async () => {
      try {
        const response = await checkBackend();

        if (active && response.status === "healthy") {
          setBackendStatus("Connected");
        } else if (active) {
          setBackendStatus("Disconnected");
        }
      } catch (error) {
        console.error("Backend connection failed:", error);

        if (active) {
          setBackendStatus("Disconnected");
        }
      }
    };

    connectBackend();

    return () => {
      active = false;
    };
  }, []);

  return (
    <Routes>

      {/* PUBLIC ROUTES */}
      <Route
        path="/login"
        element={
          <GuestRoute>
            <Login />
          </GuestRoute>
        }
      />

      <Route
        path="/register"
        element={
          <GuestRoute>
            <Register />
          </GuestRoute>
        }
      />

      {/* PROTECTED APPLICATION */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <div className="min-h-screen bg-[#F4F1E9] flex">
              <Sidebar />

              <main className="flex-1 min-w-0 p-6 md:p-10 overflow-y-auto">

                <div className="mb-5 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        backendStatus === "Connected"
                          ? "bg-green-500"
                          : backendStatus === "Disconnected"
                          ? "bg-red-500"
                          : "bg-yellow-500"
                      }`}
                    />
                    <span className="text-[#77796F]">
                      Backend: {backendStatus}
                    </span>
                  </div>

                  <span className="text-[#526B55] font-medium">
                    {student?.full_name || "Student"}
                  </span>
                </div>

                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/chat" element={<Chat />} />
                  <Route path="/documents" element={<Documents />} />
                  <Route path="/planner" element={<Planner />} />
                  <Route path="/quiz" element={<PracticeQuiz />} />
                  <Route path="/quiz-history" element={<QuizHistory />} />
                  <Route path="/flashcards" element={<Flashcards />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route
                    path="*"
                    element={<Placeholder title="Page Not Found" />}
                  />
                </Routes>

              </main>
            </div>
          </ProtectedRoute>
        }
      />

    </Routes>
  );
}


function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
