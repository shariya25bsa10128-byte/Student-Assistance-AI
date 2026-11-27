
import axios from "axios";

// ============================================
// COOKIE MANAGEMENT
// ============================================

const CSRF_COOKIE_NAME = "student_ai_csrf_token";

const getCookie = (name) => {
  if (typeof document === "undefined") {
    return null;
  }

  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith(`${name}=`));

  if (!cookie) {
    return null;
  }

  return decodeURIComponent(
    cookie.substring(name.length + 1)
  );
};


// ============================================
// AXIOS CONFIGURATION
// ============================================

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 180000,
  withCredentials: true,
});


// ============================================
// REQUEST INTERCEPTOR
// AUTOMATIC CSRF PROTECTION
// ============================================

api.interceptors.request.use(
  (config) => {
    const method = (config.method || "get").toLowerCase();

    const safeMethods = [
      "get",
      "head",
      "options",
    ];

    // Attach CSRF token to state-changing requests.
    if (!safeMethods.includes(method)) {
      const csrfToken = getCookie(CSRF_COOKIE_NAME);

      if (csrfToken) {
        config.headers = config.headers || {};

        config.headers["X-CSRF-Token"] = csrfToken;
      }
    }

    // No JWT Authorization header.
    // Authentication is handled through HttpOnly cookies.

    return config;
  },
  (error) => Promise.reject(error)
);


// ============================================
// RESPONSE INTERCEPTOR
// HANDLE EXPIRED AUTHENTICATION
// ============================================

api.interceptors.response.use(
  (response) => response,

  (error) => {
    const status = error.response?.status;

    const requestUrl = error.config?.url || "";

    const publicAuthEndpoints = [
      "/api/auth/login",
      "/api/auth/register",
    ];

    const isPublicAuthRequest = publicAuthEndpoints.some(
      (endpoint) => requestUrl.includes(endpoint)
    );

    if (
      status === 401 &&
      !isPublicAuthRequest &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(
        new Event("auth:unauthorized")
      );
    }

    return Promise.reject(error);
  }
);


// ============================================
// AUTHENTICATION APIs
// ============================================

export const registerStudent = async (
  fullName,
  email,
  password
) => {
  const response = await api.post(
    "/api/auth/register",
    {
      full_name: fullName,
      email,
      password,
    }
  );

  return response.data;
};


export const loginStudent = async (
  email,
  password
) => {
  const response = await api.post(
    "/api/auth/login",
    {
      email,
      password,
    }
  );

  return response.data;
};


export const getCurrentStudent = async () => {
  const response = await api.get("/api/auth/me");

  return response.data;
};


export const logoutStudent = async () => {
  const response = await api.post("/api/auth/logout");

  return response.data;
};


// ============================================
// UPDATE STUDENT PROFILE
// ============================================

export const updateStudentProfile = async (fullName) => {
  const response = await api.patch(
    "/api/auth/me",
    {
      full_name: fullName,
    }
  );

  return response.data;
};


// ============================================
// CHANGE STUDENT PASSWORD
// ============================================

export const changeStudentPassword = async (
  currentPassword,
  newPassword
) => {
  const response = await api.post(
    "/api/auth/change-password",
    {
      current_password: currentPassword,
      new_password: newPassword,
    }
  );

  return response.data;
};


// ============================================
// BACKEND HEALTH CHECK
// ============================================

export const checkBackend = async () => {
  const response = await api.get("/api/health");

  return response.data;
};


// ============================================
// OPENAI CHAT
// ============================================

export const sendChatMessage = async (message) => {
  const response = await api.post(
    "/api/chat/",
    {
      message,
    }
  );

  return response.data;
};


// ============================================
// UPLOAD PDF DOCUMENT
// ============================================

export const uploadDocument = async (
  file,
  onProgress
) => {
  const formData = new FormData();

  formData.append("file", file);

  const response = await api.post(
    "/api/documents/upload",
    formData,
    {
      timeout: 300000,

      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percentage = Math.round(
            (progressEvent.loaded * 100) /
            progressEvent.total
          );

          onProgress(percentage);
        }
      },
    }
  );

  return response.data;
};


// ============================================
// ASK QUESTIONS ABOUT A DOCUMENT
// ============================================

export const askDocumentQuestion = async (
  documentId,
  question,
  topK = 5
) => {
  const response = await api.post(
    `/api/documents/${encodeURIComponent(documentId)}/ask`,
    {
      question,
      top_k: topK,
    }
  );

  return response.data;
};


// ============================================
// EXAM PREPARATION ANALYSIS
// ============================================

export const analyzeDocumentForExam = async (
  documentId
) => {
  const response = await api.post(
    `/api/documents/${encodeURIComponent(documentId)}/analyze-exam`,
    {}
  );

  return response.data;
};


// ============================================
// GET UPLOADED DOCUMENTS
// ============================================

export const getDocuments = async () => {
  const response = await api.get("/api/documents/");

  return response.data;
};


// ============================================
// DELETE AN UPLOADED DOCUMENT
// ============================================

export const deleteDocument = async (documentId) => {
  const response = await api.delete(
    `/api/documents/${encodeURIComponent(documentId)}`
  );

  return response.data;
};


// ============================================
// GENERATE PRACTICE QUIZ
// ============================================

export const generateDocumentQuiz = async (
  documentId,
  numQuestions = 10,
  difficulty = "mixed"
) => {
  const response = await api.post(
    `/api/documents/${encodeURIComponent(documentId)}/generate-quiz`,
    {
      num_questions: numQuestions,
      difficulty,
    },
    {
      timeout: 300000,
    }
  );

  return response.data;
};


// ============================================
// SUBMIT PRACTICE QUIZ
// ============================================

export const submitQuiz = async (
  quizId,
  answers
) => {
  const response = await api.post(
    "/api/documents/submit-quiz",
    {
      quiz_id: quizId,
      answers,
    }
  );

  return response.data;
};


// ============================================
// QUIZ HISTORY
// ============================================

export const getQuizHistory = async (
  limit = 20
) => {
  const response = await api.get(
    `/api/documents/quiz-history?limit=${limit}`
  );

  return response.data;
};


// ============================================
// QUIZ PERFORMANCE STATISTICS
// ============================================

export const getQuizStatistics = async () => {
  const response = await api.get(
    "/api/documents/quiz-history/stats"
  );

  return response.data;
};


// ============================================
// GENERATE AI FLASHCARDS
// ============================================

export const generateDocumentFlashcards = async (
  documentId,
  numCards = 10,
  difficulty = "mixed"
) => {
  const response = await api.post(
    `/api/documents/${encodeURIComponent(documentId)}/generate-flashcards`,
    {
      num_cards: numCards,
      difficulty,
    },
    {
      timeout: 300000,
    }
  );

  return response.data;
};


// ============================================
// STUDY SESSION APIs
// ============================================

// START A STUDY SESSION

export const startStudySession = async () => {
  const response = await api.post(
    "/api/study-sessions/start"
  );

  return response.data;
};


// FINISH A STUDY SESSION

export const finishStudySession = async (sessionId) => {
  const response = await api.post(
    `/api/study-sessions/${encodeURIComponent(sessionId)}/finish`
  );

  return response.data;
};


// GET STUDY SESSION HISTORY

export const getStudySessions = async (limit = 50) => {
  const response = await api.get(
    `/api/study-sessions/?limit=${limit}`
  );

  return response.data;
};


// GET STUDY ANALYTICS

export const getStudyStatistics = async () => {
  const response = await api.get(
    "/api/study-sessions/stats"
  );

  return response.data;
};


// STUDY SESSION HEARTBEAT

export const heartbeatStudySession = async (sessionId) => {
  const response = await api.post(
    `/api/study-sessions/${encodeURIComponent(sessionId)}/heartbeat`
  );

  return response.data;
};


// RESUME STUDY SESSION

export const resumeStudySession = async (sessionId) => {
  const response = await api.post(
    `/api/study-sessions/${encodeURIComponent(sessionId)}/resume`
  );

  return response.data;
};


// ============================================
// PERSISTENT FLASHCARD DECK APIs
// ============================================

// SAVE A NEW FLASHCARD DECK

export const createFlashcardDeck = async (deck) => {
  const response = await api.post(
    "/api/flashcards/decks",
    {
      id: deck.id,
      name: deck.name,
      document_id: deck.documentId,
      provider: deck.provider || "openai",
      difficulty: deck.difficulty,
      cards: deck.cards,
    }
  );

  return response.data;
};


// GET ALL SAVED FLASHCARD DECKS

export const getFlashcardDecks = async () => {
  const response = await api.get(
    "/api/flashcards/decks"
  );

  return response.data;
};


// UPDATE AN EXISTING FLASHCARD DECK

export const updateFlashcardDeck = async (
  deckId,
  updates
) => {
  const response = await api.put(
    `/api/flashcards/decks/${encodeURIComponent(deckId)}`,
    updates
  );

  return response.data;
};


// RECORD A FLASHCARD REVIEW

export const recordFlashcardReview = async (
  deckId,
  cardId,
  status
) => {
  const response = await api.post(
    `/api/flashcards/decks/${encodeURIComponent(deckId)}/reviews`,
    {
      card_id: cardId,
      status,
    }
  );

  return response.data;
};


// DELETE A FLASHCARD DECK

export const deleteFlashcardDeck = async (deckId) => {
  const response = await api.delete(
    `/api/flashcards/decks/${encodeURIComponent(deckId)}`
  );

  return response.data;
};


// GET PERSISTENT FLASHCARD ANALYTICS

export const getFlashcardStatistics = async () => {
  const response = await api.get(
    "/api/flashcards/stats"
  );

  return response.data;
};


// ============================================
// PERSISTENT STUDY PLANNER TASKS
// ============================================

export const getStudyTasks = async () => {
  const response = await api.get(
    "/api/study-tasks/"
  );

  return response.data;
};


export const createStudyTask = async (task) => {
  const response = await api.post(
    "/api/study-tasks/",
    task
  );

  return response.data;
};


export const updateStudyTask = async (
  taskId,
  updates
) => {
  const response = await api.put(
    `/api/study-tasks/${encodeURIComponent(taskId)}`,
    updates
  );

  return response.data;
};


export const deleteStudyTask = async (taskId) => {
  const response = await api.delete(
    `/api/study-tasks/${encodeURIComponent(taskId)}`
  );

  return response.data;
};


// ============================================
// DEFAULT API EXPORT
// ============================================

export default api;
