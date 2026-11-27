
import { useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  ArrowRight,
  BookOpen,
  FileText,
  MessageCircle,
  Plus,
  TrendingUp,
  CalendarDays,
  Brain,
  ClipboardCheck,
  Target,
  Award,
  RefreshCw,
  Clock,
  Flame,
  Timer,
  CheckCircle2,
  Circle,
  Layers,
  BookMarked,
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

import {
  getDocuments,
  getQuizStatistics,
  getQuizHistory,
  getStudyStatistics,
  getStudySessions,
  getStudyTasks,
  getFlashcardStatistics,
} from "../services/api";


function Dashboard() {
  const navigate = useNavigate();
  const { student } = useAuth();

  const [documents, setDocuments] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [quizHistory, setQuizHistory] = useState([]);

  const [studyStatistics, setStudyStatistics] = useState(null);
  const [studySessions, setStudySessions] = useState([]);

  const [tasks, setTasks] = useState([]);
  const [flashcardStatistics, setFlashcardStatistics] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");


  // ============================================
  // LOAD ALL DASHBOARD DATA
  // ============================================

  const loadDashboard = async () => {
    setLoading(true);
    setError("");

    const results = await Promise.allSettled([
      getDocuments(),
      getQuizStatistics(),
      getQuizHistory(100),
      getStudyStatistics(),
      getStudySessions(50),
      getStudyTasks(),
      getFlashcardStatistics(),
    ]);

    const [
      documentResult,
      quizStatsResult,
      quizHistoryResult,
      studyStatsResult,
      studySessionsResult,
      tasksResult,
      flashcardResult,
    ] = results;

    if (documentResult.status === "fulfilled") {
      setDocuments(documentResult.value.documents || []);
    }

    if (quizStatsResult.status === "fulfilled") {
      setStatistics(
        quizStatsResult.value.statistics || null
      );
    }

    if (quizHistoryResult.status === "fulfilled") {
      setQuizHistory(
        quizHistoryResult.value.history || []
      );
    }

    if (studyStatsResult.status === "fulfilled") {
      setStudyStatistics(
        studyStatsResult.value.statistics || null
      );
    }

    if (studySessionsResult.status === "fulfilled") {
      setStudySessions(
        studySessionsResult.value.sessions || []
      );
    }

    if (tasksResult.status === "fulfilled") {
      setTasks(tasksResult.value.tasks || []);
    }

    if (flashcardResult.status === "fulfilled") {
      setFlashcardStatistics(
        flashcardResult.value.statistics || null
      );
    }

    const failedCount = results.filter(
      (result) => result.status === "rejected"
    ).length;

    if (failedCount === results.length) {
      setError(
        "Unable to load dashboard information. Please try again."
      );
    } else if (failedCount > 0) {
      setError(
        "Some dashboard information could not be loaded. Check your connection and refresh."
      );
    }

    setLoading(false);
  };


  useEffect(() => {
    loadDashboard();
  }, []);


  // ============================================
  // DATE AND TIME HELPERS
  // ============================================

  const formatDate = (value) => {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }

    return date.toLocaleDateString("en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };


  const formatDuration = (seconds = 0) => {
    const totalMinutes = Math.floor(
      Number(seconds || 0) / 60
    );

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }

    return `${minutes}m`;
  };


  const formatHours = (hours = 0) => {
    const value = Number(hours || 0);

    if (value < 1) {
      return `${Math.round(value * 60)} min`;
    }

    return `${value.toFixed(1)} hrs`;
  };


  // ============================================
  // QUIZ PERFORMANCE DATA
  // ============================================

  const weeklyData = useMemo(() => {
    const days = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - i);

      const dateKey = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");

      const dayAttempts = quizHistory.filter((attempt) => {
        if (!attempt.created_at) return false;

        const attemptDate = new Date(attempt.created_at);

        if (Number.isNaN(attemptDate.getTime())) {
          return false;
        }

        const attemptKey = [
          attemptDate.getFullYear(),
          String(attemptDate.getMonth() + 1).padStart(2, "0"),
          String(attemptDate.getDate()).padStart(2, "0"),
        ].join("-");

        return attemptKey === dateKey;
      });

      const average = dayAttempts.length
        ? dayAttempts.reduce(
            (sum, attempt) =>
              sum + Number(attempt.percentage || 0),
            0
          ) / dayAttempts.length
        : 0;

      days.push({
        label: date.toLocaleDateString("en-US", {
          weekday: "short",
        }),
        attempts: dayAttempts.length,
        average: Math.round(average),
      });
    }

    return days;
  }, [quizHistory]);


  // ============================================
  // STUDY ACTIVITY DATA
  // ============================================

  const weeklyStudyActivity = useMemo(() => {
    return studyStatistics?.weekly_activity || [];
  }, [studyStatistics]);


  const weeklyFlashcardActivity = useMemo(() => {
    return flashcardStatistics?.weekly_activity || [];
  }, [flashcardStatistics]);


  // ============================================
  // TASK ANALYTICS
  // ============================================

  const completedTasks = tasks.filter(
    (task) => task.completed
  );

  const pendingTasks = tasks.filter(
    (task) => !task.completed
  );

  const taskCompletionPercentage = tasks.length
    ? Math.round(
        (completedTasks.length / tasks.length) * 100
      )
    : 0;


  const upcomingTasks = [...pendingTasks]
    .sort((a, b) => {
      const dateComparison = a.date.localeCompare(b.date);

      if (dateComparison !== 0) {
        return dateComparison;
      }

      return a.time.localeCompare(b.time);
    })
    .slice(0, 5);


  // ============================================
  // QUIZ STATISTICS
  // ============================================

  const totalDocuments = documents.length;

  const totalQuizzes = Number(
    statistics?.total_attempts ?? quizHistory.length
  );

  const averageScore = Number(
    statistics?.average_percentage ?? 0
  );

  const totalQuestions = Number(
    statistics?.total_questions_answered ?? 0
  );

  const bestScore = Number(
    statistics?.best_percentage ?? 0
  );

  const hasQuizData = totalQuizzes > 0;


  const recentQuizzes = [...quizHistory]
    .sort(
      (a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
    )
    .slice(0, 5);


  // ============================================
  // STUDY STATISTICS
  // ============================================

  const totalStudyHours = Number(
    studyStatistics?.total_study_hours ?? 0
  );

  const totalStudySessions = Number(
    studyStatistics?.total_sessions ?? 0
  );

  const todayStudyMinutes = Number(
    studyStatistics?.today_study_minutes ?? 0
  );

  const currentStreak = Number(
    studyStatistics?.current_streak_days ?? 0
  );

  const recentStudySessions = studySessions
    .filter((session) => session.is_completed)
    .slice(0, 5);


  // ============================================
  // FLASHCARD STATISTICS
  // ============================================

  const totalDecks = Number(
    flashcardStatistics?.total_decks ?? 0
  );

  const totalCards = Number(
    flashcardStatistics?.total_cards ?? 0
  );

  const learnedCards = Number(
    flashcardStatistics?.learned_cards ?? 0
  );

  const revisionCards = Number(
    flashcardStatistics?.revision_cards ?? 0
  );

  const masteryPercentage = Number(
    flashcardStatistics?.mastery_percentage ?? 0
  );

  const reviewEvents = Number(
    flashcardStatistics?.review_events ?? 0
  );


  // ============================================
  // STATISTIC CARD
  // ============================================

  const StatCard = ({
    label,
    value,
    icon: Icon,
    description,
  }) => (
    <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-5">
      <div className="flex justify-between items-center mb-5">
        <span className="text-sm text-[#85877D]">
          {label}
        </span>

        <div className="w-10 h-10 bg-[#E8EFE5] rounded-xl flex items-center justify-center">
          <Icon size={19} className="text-[#54765A]" />
        </div>
      </div>

      <p className="text-3xl font-bold text-[#344B3B]">
        {loading ? "—" : value}
      </p>

      <p className="text-xs text-[#99998F] mt-2">
        {description}
      </p>
    </div>
  );


  // ============================================
  // PROGRESS BAR
  // ============================================

  const ProgressBar = ({
    percentage,
    color = "bg-[#78947B]",
  }) => (
    <div className="w-full h-2.5 bg-[#E8EFE5] rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{
          width: `${Math.min(
            100,
            Math.max(0, Number(percentage || 0))
          )}%`,
        }}
      />
    </div>
  );


  // ============================================
  // MAIN UI
  // ============================================

  return (
    <div className="max-w-7xl mx-auto space-y-9">

      {/* WELCOME HEADER */}

      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <p className="text-sm text-[#929388] mb-2">
            YOUR PERSONAL LEARNING SPACE
          </p>

          <h1 className="text-3xl font-bold text-[#344B3B]">
            Welcome, {student?.full_name?.split(" ")[0] || "Student"}! 🌿
          </h1>

          <p className="text-[#85877D] mt-2">
            Here's an overview of your learning journey.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-sm text-[#77796F] bg-[#FFFCF5] border border-[#E5E0D5] rounded-xl px-4 py-3">
            <CalendarDays
              size={16}
              className="inline mr-2 text-[#78947B]"
            />
            Your learning workspace
          </div>

          <button
            onClick={loadDashboard}
            disabled={loading}
            title="Refresh dashboard"
            className="p-3 rounded-xl bg-[#FFFCF5] border border-[#E5E0D5] text-[#54765A] hover:bg-[#E8EFE5] disabled:opacity-50 transition"
          >
            <RefreshCw
              size={18}
              className={loading ? "animate-spin" : ""}
            />
          </button>
        </div>
      </div>


      {/* AI HERO CARD */}

      <div className="bg-[#E6EDE2] rounded-3xl p-8 md:p-10 relative overflow-hidden">
        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 bg-[#F8FAF5] text-[#54765A] rounded-full px-4 py-2 text-xs font-semibold mb-5">
            <Sparkles size={14} />
            YOUR AI STUDY COMPANION
          </div>

          <h2 className="text-3xl md:text-4xl font-bold text-[#344B3B] leading-tight">
            Learning becomes easier when you have the right assistant.
          </h2>

          <p className="text-[#6D7C6D] mt-4 leading-relaxed">
            Ask questions, understand complex concepts, explore
            your notes and prepare for examinations with AI.
          </p>

          <button
            onClick={() => navigate("/chat")}
            className="mt-7 bg-[#54765A] hover:bg-[#405E46] text-white rounded-xl px-6 py-3 flex items-center gap-3 text-sm font-semibold transition-all"
          >
            Start a conversation
            <ArrowRight size={17} />
          </button>
        </div>

        <div className="absolute right-10 bottom-4 opacity-10 hidden md:block">
          <Brain size={190} color="#344B3B" />
        </div>
      </div>


      {/* ERROR MESSAGE */}

      {error && (
        <div
          role="alert"
          className="bg-[#F8E8E4] text-[#A34F43] rounded-xl p-4 text-sm"
        >
          {error}
        </div>
      )}


      {/* OVERALL LEARNING STATISTICS */}

      <section>
        <div className="mb-5">
          <h2 className="text-xl font-bold text-[#344B3B]">
            Your learning overview
          </h2>

          <p className="text-sm text-[#85877D] mt-1">
            Your actual activity and performance across the application.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <StatCard
            label="Documents"
            value={totalDocuments}
            icon={FileText}
            description="Uploaded study materials"
          />

          <StatCard
            label="Total study time"
            value={formatHours(totalStudyHours)}
            icon={Timer}
            description="Time from completed study sessions"
          />

          <StatCard
            label="Study streak"
            value={`${currentStreak} days`}
            icon={Flame}
            description="Consecutive days with recorded study"
          />

          <StatCard
            label="Study sessions"
            value={totalStudySessions}
            icon={Clock}
            description="Completed study sessions"
          />

          <StatCard
            label="Quizzes completed"
            value={totalQuizzes}
            icon={ClipboardCheck}
            description="Saved quiz attempts"
          />

          <StatCard
            label="Average quiz score"
            value={`${averageScore.toFixed(1)}%`}
            icon={TrendingUp}
            description="Across completed quizzes"
          />

          <StatCard
            label="Flashcard mastery"
            value={`${masteryPercentage.toFixed(1)}%`}
            icon={Brain}
            description="Cards currently marked learned"
          />

          <StatCard
            label="Tasks completed"
            value={`${completedTasks.length}/${tasks.length}`}
            icon={CheckCircle2}
            description="Completed study planner tasks"
          />
        </div>
      </section>


      {/* STUDY ACTIVITY */}

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* WEEKLY STUDY CHART */}

        <div className="lg:col-span-2 bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-7">
            <div>
              <h2 className="font-bold text-[#344B3B] text-lg">
                Weekly study activity
              </h2>

              <p className="text-sm text-[#85877D] mt-1">
                Your recorded study time over the last seven days.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#54765A] bg-[#E8EFE5] rounded-full px-3 py-2">
              <Clock size={14} />
              Last 7 days
            </div>
          </div>

          {!loading && weeklyStudyActivity.length === 0 ? (
            <div className="py-12 text-center">
              <Timer
                size={34}
                className="mx-auto text-[#C5C8BB] mb-3"
              />

              <p className="font-medium text-[#666A60]">
                No study activity yet
              </p>

              <p className="text-xs text-[#99998F] mt-2">
                Start a study session to track your activity.
              </p>

              <button
                onClick={() => navigate("/planner")}
                className="mt-5 text-sm text-[#54765A] font-semibold"
              >
                Open study planner →
              </button>
            </div>
          ) : (
            <div>
              <div className="h-52 flex items-end justify-between gap-3 border-b border-[#E5E0D5] pb-3">
                {weeklyStudyActivity.map((day) => {
                  const maxMinutes = Math.max(
                    ...weeklyStudyActivity.map(
                      (item) => Number(item.duration_minutes || 0)
                    ),
                    1
                  );

                  const minutes = Number(
                    day.duration_minutes || 0
                  );

                  const height = minutes > 0
                    ? Math.max((minutes / maxMinutes) * 100, 5)
                    : 3;

                  return (
                    <div
                      key={day.date}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-2"
                    >
                      <span className="text-xs font-semibold text-[#54765A]">
                        {minutes > 0
                          ? formatDuration(day.duration_seconds)
                          : ""}
                      </span>

                      <div className="w-full flex items-end justify-center h-36">
                        <div
                          title={`${formatDuration(day.duration_seconds)} studied`}
                          className={`w-full max-w-12 rounded-t-lg transition-all ${
                            minutes > 0
                              ? "bg-[#78947B]"
                              : "bg-[#E8EFE5]"
                          }`}
                          style={{
                            height: `${height}%`,
                          }}
                        />
                      </div>

                      <span className="text-xs text-[#85877D]">
                        {day.day}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-[#99998F] mt-4">
                Only completed study sessions are included in these totals.
              </p>
            </div>
          )}
        </div>


        {/* TODAY'S STUDY SUMMARY */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <h2 className="font-bold text-[#344B3B] text-lg">
            Study summary
          </h2>

          <p className="text-sm text-[#85877D] mt-1 mb-6">
            Your current study progress.
          </p>

          <div className="space-y-5">
            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <Timer className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Study time today
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading
                    ? "—"
                    : formatDuration(todayStudyMinutes * 60)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <Flame className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Current study streak
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading ? "—" : `${currentStreak} days`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <BookOpen className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Total study time
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading ? "—" : formatHours(totalStudyHours)}
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={() => navigate("/planner")}
            className="w-full mt-5 bg-[#E8EFE5] hover:bg-[#DDE8D9] text-[#54765A] rounded-xl py-3 text-sm font-semibold transition"
          >
            Open study planner →
          </button>
        </div>
      </section>


      {/* STUDY PLANNER PROGRESS */}

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* TASK COMPLETION */}

        <div className="lg:col-span-1 bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
              <CalendarDays size={21} className="text-[#54765A]" />
            </div>

            <div>
              <h2 className="font-bold text-[#344B3B]">
                Planner progress
              </h2>

              <p className="text-xs text-[#85877D] mt-1">
                Your saved study tasks
              </p>
            </div>
          </div>

          <div className="flex justify-between items-end mb-3">
            <span className="text-sm text-[#85877D]">
              Completion rate
            </span>

            <span className="text-2xl font-bold text-[#344B3B]">
              {loading ? "—" : `${taskCompletionPercentage}%`}
            </span>
          </div>

          <ProgressBar
            percentage={taskCompletionPercentage}
          />

          <div className="grid grid-cols-2 gap-3 mt-6">
            <div className="bg-[#F4F1E9] rounded-xl p-4">
              <p className="text-xs text-[#85877D]">
                Completed
              </p>

              <p className="text-2xl font-bold text-[#54765A] mt-1">
                {loading ? "—" : completedTasks.length}
              </p>
            </div>

            <div className="bg-[#F4F1E9] rounded-xl p-4">
              <p className="text-xs text-[#85877D]">
                Pending
              </p>

              <p className="text-2xl font-bold text-[#344B3B] mt-1">
                {loading ? "—" : pendingTasks.length}
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate("/planner")}
            className="w-full mt-5 bg-[#E8EFE5] hover:bg-[#DDE8D9] text-[#54765A] rounded-xl py-3 text-sm font-semibold transition"
          >
            Manage study tasks →
          </button>
        </div>


        {/* UPCOMING TASKS */}

        <div className="lg:col-span-2 bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="font-bold text-[#344B3B]">
                Upcoming study tasks
              </h2>

              <p className="text-xs text-[#85877D] mt-1">
                Your next pending tasks.
              </p>
            </div>

            <button
              onClick={() => navigate("/planner")}
              className="text-[#54765A] text-sm font-medium"
            >
              View planner →
            </button>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-[#85877D]">
              Loading your tasks...
            </p>
          ) : upcomingTasks.length === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2
                size={32}
                className="mx-auto text-[#C5C8BB] mb-3"
              />

              <p className="text-sm font-medium text-[#666A60]">
                No pending tasks
              </p>

              <p className="text-xs text-[#99998F] mt-2">
                Add a task to organize your next study session.
              </p>

              <button
                onClick={() => navigate("/planner")}
                className="mt-4 text-sm text-[#54765A] font-semibold"
              >
                Create a study task →
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F4F1E9]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Circle
                      size={19}
                      className="text-[#78947B] shrink-0"
                    />

                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#344B3B] truncate">
                        {task.title}
                      </p>

                      <p className="text-xs text-[#85877D] mt-1">
                        {task.subject} · {formatDate(task.date)} · {task.time}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full shrink-0 ${
                      task.priority === "high"
                        ? "bg-[#F8E8E4] text-[#A34F43]"
                        : task.priority === "medium"
                          ? "bg-[#F3EEDC] text-[#8B7743]"
                          : "bg-[#E8EFE5] text-[#54765A]"
                    }`}
                  >
                    {task.priority}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>


      {/* FLASHCARD ANALYTICS */}

      <section className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-7">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
              <Layers size={21} className="text-[#54765A]" />
            </div>

            <div>
              <h2 className="font-bold text-[#344B3B] text-lg">
                Flashcard learning progress
              </h2>

              <p className="text-sm text-[#85877D] mt-1">
                Track what you've learned and what needs revision.
              </p>
            </div>
          </div>

          <button
            onClick={() => navigate("/flashcards")}
            className="text-[#54765A] text-sm font-medium"
          >
            Open flashcards →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
          <div className="bg-[#F4F1E9] rounded-xl p-4">
            <p className="text-xs text-[#85877D]">
              Saved decks
            </p>

            <p className="text-2xl font-bold text-[#344B3B] mt-2">
              {loading ? "—" : totalDecks}
            </p>
          </div>

          <div className="bg-[#F4F1E9] rounded-xl p-4">
            <p className="text-xs text-[#85877D]">
              Total cards
            </p>

            <p className="text-2xl font-bold text-[#344B3B] mt-2">
              {loading ? "—" : totalCards}
            </p>
          </div>

          <div className="bg-[#F4F1E9] rounded-xl p-4">
            <p className="text-xs text-[#85877D]">
              Learned cards
            </p>

            <p className="text-2xl font-bold text-[#54765A] mt-2">
              {loading ? "—" : learnedCards}
            </p>
          </div>

          <div className="bg-[#F4F1E9] rounded-xl p-4">
            <p className="text-xs text-[#85877D]">
              Need revision
            </p>

            <p className="text-2xl font-bold text-[#8B7743] mt-2">
              {loading ? "—" : revisionCards}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div>
            <div className="flex justify-between items-center mb-3">
              <span className="text-sm font-medium text-[#344B3B]">
                Overall mastery
              </span>

              <span className="text-lg font-bold text-[#54765A]">
                {loading ? "—" : `${masteryPercentage.toFixed(1)}%`}
              </span>
            </div>

            <ProgressBar percentage={masteryPercentage} />

            <p className="text-xs text-[#99998F] mt-3">
              Based on the current status of all saved flashcards.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <BookMarked size={19} className="text-[#54765A]" />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Review events
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading ? "—" : reviewEvents}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <CheckCircle2 size={19} className="text-[#54765A]" />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Unique cards reviewed
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading
                    ? "—"
                    : Number(
                        flashcardStatistics?.unique_cards_reviewed || 0
                      )}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* FLASHCARD WEEKLY ACTIVITY */}

        <div className="mt-8 pt-6 border-t border-[#E5E0D5]">
          <h3 className="font-semibold text-[#344B3B] mb-4">
            Flashcard reviews — last seven days
          </h3>

          {loading ? (
            <p className="text-sm text-[#85877D]">
              Loading review activity...
            </p>
          ) : weeklyFlashcardActivity.length === 0 ? (
            <p className="text-sm text-[#85877D]">
              No review activity available yet.
            </p>
          ) : (
            <div className="grid grid-cols-7 gap-2">
              {weeklyFlashcardActivity.map((day) => {
                const maxReviews = Math.max(
                  ...weeklyFlashcardActivity.map(
                    (item) => Number(item.reviews || 0)
                  ),
                  1
                );

                const reviews = Number(day.reviews || 0);

                return (
                  <div
                    key={day.date}
                    className="text-center"
                  >
                    <p className="text-xs text-[#54765A] font-semibold mb-2">
                      {reviews}
                    </p>

                    <div className="h-16 flex items-end justify-center">
                      <div
                        className={`w-full max-w-10 rounded-t-md ${
                          reviews > 0
                            ? "bg-[#78947B]"
                            : "bg-[#E8EFE5]"
                        }`}
                        style={{
                          height: reviews > 0
                            ? `${Math.max(
                                (reviews / maxReviews) * 100,
                                8
                              )}%`
                            : "5%",
                        }}
                        title={`${reviews} reviews`}
                      />
                    </div>

                    <p className="text-xs text-[#85877D] mt-2">
                      {new Date(
                        `${day.date}T00:00:00`
                      ).toLocaleDateString("en-US", {
                        weekday: "short",
                      })}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>


      {/* QUIZ PERFORMANCE ANALYTICS */}

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* WEEKLY QUIZ PERFORMANCE */}

        <div className="lg:col-span-2 bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-7">
            <div>
              <h2 className="font-bold text-[#344B3B] text-lg">
                Weekly quiz performance
              </h2>

              <p className="text-sm text-[#85877D] mt-1">
                Average quiz score for the last seven days.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#54765A] bg-[#E8EFE5] rounded-full px-3 py-2">
              <TrendingUp size={14} />
              Last 7 days
            </div>
          </div>

          {!loading && !hasQuizData ? (
            <div className="py-12 text-center">
              <TrendingUp
                size={34}
                className="mx-auto text-[#C5C8BB] mb-3"
              />

              <p className="font-medium text-[#666A60]">
                No quiz performance yet
              </p>

              <p className="text-xs text-[#99998F] mt-2">
                Complete a practice quiz to see your progress.
              </p>

              <button
                onClick={() => navigate("/quiz")}
                className="mt-5 text-sm text-[#54765A] font-semibold"
              >
                Start a practice quiz →
              </button>
            </div>
          ) : (
            <div>
              <div className="h-52 flex items-end justify-between gap-3 border-b border-[#E5E0D5] pb-3">
                {weeklyData.map((day) => (
                  <div
                    key={day.label}
                    className="flex-1 h-full flex flex-col justify-end items-center gap-2"
                  >
                    <span className="text-xs font-semibold text-[#54765A]">
                      {day.attempts > 0
                        ? `${day.average}%`
                        : ""}
                    </span>

                    <div className="w-full flex items-end justify-center h-36">
                      <div
                        title={`${day.average}% average, ${day.attempts} quiz attempts`}
                        className={`w-full max-w-12 rounded-t-lg transition-all ${
                          day.attempts > 0
                            ? "bg-[#78947B]"
                            : "bg-[#E8EFE5]"
                        }`}
                        style={{
                          height: day.attempts > 0
                            ? `${Math.max(day.average, 5)}%`
                            : "5%",
                        }}
                      />
                    </div>

                    <span className="text-xs text-[#85877D]">
                      {day.label}
                    </span>
                  </div>
                ))}
              </div>

              <p className="text-xs text-[#99998F] mt-4">
                Each bar represents the average score of quizzes completed that day.
              </p>
            </div>
          )}
        </div>


        {/* PERFORMANCE SUMMARY */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <h2 className="font-bold text-[#344B3B] text-lg">
            Performance highlights
          </h2>

          <p className="text-sm text-[#85877D] mt-1 mb-6">
            Your quiz achievements.
          </p>

          <div className="space-y-5">
            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <Award className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Best quiz score
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading ? "—" : `${bestScore.toFixed(1)}%`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <ClipboardCheck className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Completed attempts
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading ? "—" : totalQuizzes}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <Target className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Correct answers
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading
                    ? "—"
                    : Number(statistics?.total_correct_answers || 0)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 bg-[#F4F1E9] rounded-xl">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center">
                <BookOpen className="text-[#54765A]" size={22} />
              </div>

              <div>
                <p className="text-xs text-[#85877D]">
                  Questions answered
                </p>

                <p className="text-xl font-bold text-[#344B3B]">
                  {loading ? "—" : totalQuestions}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>


      {/* QUICK ACTIONS */}

      <section>
        <h2 className="text-xl font-bold text-[#344B3B] mb-5">
          Explore your workspace
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              title: "Ask AI anything",
              description: "Understand concepts and solve academic doubts.",
              icon: MessageCircle,
              path: "/chat",
            },
            {
              title: "Upload study materials",
              description: "Build your own searchable academic library.",
              icon: BookOpen,
              path: "/documents",
            },
            {
              title: "Create a study plan",
              description: "Organize your learning and study sessions.",
              icon: CalendarDays,
              path: "/planner",
            },
          ].map((action) => {
            const Icon = action.icon;

            return (
              <button
                key={action.title}
                onClick={() => navigate(action.path)}
                className="text-left bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6 hover:border-[#A8BBA5] hover:shadow-sm transition-all group"
              >
                <div className="w-11 h-11 rounded-xl bg-[#E8EFE5] flex items-center justify-center mb-5">
                  <Icon size={21} className="text-[#54765A]" />
                </div>

                <h3 className="font-semibold text-[#344B3B] mb-2">
                  {action.title}
                </h3>

                <p className="text-sm text-[#85877D] leading-relaxed">
                  {action.description}
                </p>

                <div className="mt-5 flex items-center gap-2 text-sm font-medium text-[#54765A]">
                  Explore
                  <ArrowRight
                    size={15}
                    className="group-hover:translate-x-1 transition-transform"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>


      {/* RECENT ACTIVITY AND STUDY LIBRARY */}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* RECENT QUIZZES */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="font-bold text-[#344B3B]">
                Recent quiz activity
              </h2>

              <p className="text-xs text-[#85877D] mt-1">
                Your latest completed assessments.
              </p>
            </div>

            <button
              onClick={() => navigate("/quiz-history")}
              className="text-[#54765A] text-sm font-medium"
            >
              View all →
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-[#85877D]">
              Loading quiz activity...
            </p>
          ) : recentQuizzes.length === 0 ? (
            <div className="py-10 text-center">
              <ClipboardCheck
                size={30}
                className="mx-auto text-[#C5C8BB] mb-3"
              />

              <p className="text-sm font-medium text-[#666A60]">
                No quizzes completed yet
              </p>

              <p className="text-xs text-[#99998F] mt-2">
                Your completed quizzes will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentQuizzes.map((quiz) => (
                <div
                  key={quiz.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4F1E9]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#344B3B] truncate">
                      {quiz.filename}
                    </p>

                    <p className="text-xs text-[#85877D] mt-1">
                      {formatDate(quiz.created_at)} · {quiz.difficulty}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-bold text-[#54765A]">
                      {Number(quiz.percentage).toFixed(1)}%
                    </p>

                    <p className="text-xs text-[#85877D]">
                      {quiz.score}/{quiz.total_questions}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>


        {/* RECENT STUDY SESSIONS */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="font-bold text-[#344B3B]">
                Recent study sessions
              </h2>

              <p className="text-xs text-[#85877D] mt-1">
                Your latest recorded sessions.
              </p>
            </div>

            <button
              onClick={() => navigate("/planner")}
              className="text-[#54765A] text-sm font-medium"
            >
              Open planner →
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-[#85877D]">
              Loading study sessions...
            </p>
          ) : recentStudySessions.length === 0 ? (
            <div className="py-10 text-center">
              <Clock
                size={30}
                className="mx-auto text-[#C5C8BB] mb-3"
              />

              <p className="text-sm font-medium text-[#666A60]">
                No completed sessions yet
              </p>

              <p className="text-xs text-[#99998F] mt-2">
                Your completed study sessions will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentStudySessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4F1E9]"
                >
                  <div>
                    <p className="font-semibold text-sm text-[#344B3B]">
                      Study session
                    </p>

                    <p className="text-xs text-[#85877D] mt-1">
                      {formatDate(session.started_at)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-bold text-[#54765A]">
                      {formatDuration(session.duration_seconds)}
                    </p>

                    <p className="text-xs text-[#85877D]">
                      Completed
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>


      {/* STUDY LIBRARY */}

      <section>
        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="font-bold text-[#344B3B]">
                Your study library
              </h2>

              <p className="text-xs text-[#85877D] mt-1">
                Your uploaded academic resources.
              </p>
            </div>

            <button
              onClick={() => navigate("/documents")}
              className="text-[#54765A] text-sm font-medium flex items-center gap-1"
            >
              <Plus size={16} />
              Add
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-sm text-[#85877D]">
              Loading documents...
            </p>
          ) : documents.length === 0 ? (
            <div className="py-10 text-center">
              <FileText
                size={30}
                className="mx-auto text-[#C5C8BB] mb-3"
              />

              <p className="text-sm font-medium text-[#666A60]">
                Your library is empty
              </p>

              <p className="text-xs text-[#99998F] mt-2">
                Upload your first PDF to get started.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documents.slice(0, 5).map((document) => (
                <div
                  key={document.document_id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-[#F4F1E9]"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#E8EFE5] flex items-center justify-center shrink-0">
                    <FileText size={19} className="text-[#54765A]" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-[#344B3B] truncate">
                      {document.filename}
                    </p>

                    <p className="text-xs text-[#85877D] mt-1">
                      {document.pages_processed} pages · {document.chunks_count} chunks
                    </p>
                  </div>
                </div>
              ))}

              {documents.length > 5 && (
                <button
                  onClick={() => navigate("/documents")}
                  className="w-full text-center text-sm font-medium text-[#54765A] pt-2"
                >
                  View all {documents.length} documents →
                </button>
              )}
            </div>
          )}
        </div>
      </section>


      {/* FOOTER */}

      <div className="flex items-center gap-2 text-xs text-[#99998F] pb-3">
        <Clock size={14} />
        Dashboard analytics are based on your saved account activity.
      </div>

    </div>
  );
}

export default Dashboard;
