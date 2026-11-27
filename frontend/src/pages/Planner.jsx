
import { useEffect, useMemo, useRef, useState } from "react";

import {
  CalendarDays,
  Clock,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  BookOpen,
  Target,
  TrendingUp,
  ListTodo,
  X,
  Play,
  Square,
  Flame,
  RefreshCw,
} from "lucide-react";

import {
  startStudySession,
  finishStudySession,
  getStudySessions,
  getStudyStatistics,
  heartbeatStudySession,
  resumeStudySession,
  getStudyTasks,
  createStudyTask,
  updateStudyTask,
  deleteStudyTask,
} from "../services/api";


const STORAGE_KEY = "student-ai-study-tasks";
const MIGRATION_KEY = "student-ai-study-tasks-migrated";

const todayString = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();

  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

const initialForm = {
  title: "",
  subject: "",
  date: todayString(),
  time: "09:00",
  priority: "medium",
};

const priorityStyles = {
  high: "bg-rose-100 text-rose-700",
  medium: "bg-amber-100 text-amber-700",
  low: "bg-emerald-100 text-emerald-700",
};


// ============================================
// TASK HELPERS
// ============================================

function normalizeTask(task) {
  return {
    id: task.id,
    title: task.title,
    subject: task.subject,
    date: task.date,
    time: task.time,
    priority: task.priority || "medium",
    completed: Boolean(task.completed),
    createdAt: task.createdAt || task.created_at || null,
  };
}

function taskSignature(task) {
  return [
    task.title?.trim().toLowerCase(),
    task.subject?.trim().toLowerCase(),
    task.date,
    task.time,
    task.priority || "medium",
    Boolean(task.completed),
  ].join("|");
}

function formatDate(dateString) {
  if (dateString === todayString()) return "Today";

  const date = new Date(`${dateString}T00:00:00`);

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDuration(totalSeconds) {
  const safeSeconds = Math.max(0, totalSeconds || 0);

  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0"),
  ].join(":");
}

function readLocalTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const parsed = saved ? JSON.parse(saved) : [];

    return Array.isArray(parsed)
      ? parsed.map(normalizeTask)
      : [];
  } catch {
    return [];
  }
}


export default function Planner() {

  // ============================================
  // TASK STATE
  // ============================================

  const [tasks, setTasks] = useState(readLocalTasks);

  const [form, setForm] = useState(initialForm);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("all");

  const [error, setError] = useState("");
  const [tasksLoading, setTasksLoading] = useState(true);
  const [taskSaving, setTaskSaving] = useState(false);

  const [taskMessage, setTaskMessage] = useState("");

  const taskRequestInFlight = useRef(false);


  // ============================================
  // PERSISTENT STUDY TIMER STATE
  // ============================================

  const [activeSession, setActiveSession] = useState(null);
  const [recoverySession, setRecoverySession] = useState(null);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [studyStats, setStudyStats] = useState(null);

  const [timerLoading, setTimerLoading] = useState(false);
  const [timerError, setTimerError] = useState("");
  const [timerMessage, setTimerMessage] = useState("");

  const heartbeatInFlight = useRef(false);


  // ============================================
  // LOAD TASKS FROM POSTGRESQL
  // ============================================

  useEffect(() => {
    let cancelled = false;

    const loadTasks = async () => {
      setTasksLoading(true);
      setError("");

      try {
        const response = await getStudyTasks();

        if (cancelled) return;

        const remoteTasks = (
          response.tasks || []
        ).map(normalizeTask);

        // Import legacy browser tasks only once.
        const migrationCompleted =
          localStorage.getItem(MIGRATION_KEY) === "true";

        if (!migrationCompleted) {
          const localTasks = readLocalTasks();

          const existingSignatures = new Set(
            remoteTasks.map(taskSignature)
          );

          let migrationSuccessful = true;

          for (const oldTask of localTasks) {
            if (cancelled) return;

            const signature = taskSignature(oldTask);

            if (existingSignatures.has(signature)) {
              continue;
            }

            try {
              const result = await createStudyTask({
                title: oldTask.title,
                subject: oldTask.subject,
                date: oldTask.date,
                time: oldTask.time,
                priority: oldTask.priority || "medium",
                completed: Boolean(oldTask.completed),
              });

              const savedTask = normalizeTask(
                result.task || result
              );

              remoteTasks.push(savedTask);
              existingSignatures.add(signature);

            } catch (migrationError) {
              migrationSuccessful = false;

              console.error(
                "Task migration failed:",
                migrationError
              );
            }
          }

          if (migrationSuccessful) {
            localStorage.setItem(MIGRATION_KEY, "true");
            localStorage.removeItem(STORAGE_KEY);
          }
        }

        if (!cancelled) {
          setTasks(remoteTasks);
          setTaskMessage("");
        }

      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            "Unable to load your study tasks. Please check your connection."
          );

          // Keep the browser copy visible if the API is unavailable.
          setTasks(readLocalTasks());
        }

      } finally {
        if (!cancelled) {
          setTasksLoading(false);
        }
      }
    };

    loadTasks();

    return () => {
      cancelled = true;
    };
  }, []);


  // ============================================
  // LOAD PERSISTED STUDY DATA
  // ============================================

  useEffect(() => {
    let cancelled = false;

    const loadStudyData = async () => {
      try {
        const [history, statistics] = await Promise.all([
          getStudySessions(),
          getStudyStatistics(),
        ]);

        if (cancelled) return;

        setStudyStats(statistics.statistics);

        const unfinished = history.sessions?.find(
          (session) =>
            !session.is_completed && !session.ended_at
        );

        if (unfinished) {
          setRecoverySession(unfinished);
          setElapsedSeconds(
            unfinished.duration_seconds || 0
          );
        }

      } catch (err) {
        if (!cancelled) {
          setTimerError(
            err.response?.data?.detail ||
            "Unable to load your study timer data."
          );
        }
      }
    };

    loadStudyData();

    return () => {
      cancelled = true;
    };
  }, []);


  // ============================================
  // TIMER DISPLAY
  // ============================================

  useEffect(() => {
    if (!activeSession) return;

    const interval = setInterval(() => {
      setElapsedSeconds((previous) => previous + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [activeSession]);


  // ============================================
  // AUTOMATIC HEARTBEAT EVERY 15 SECONDS
  // ============================================

  useEffect(() => {
    if (!activeSession?.id) return;

    const sendHeartbeat = async () => {
      if (heartbeatInFlight.current) return;

      heartbeatInFlight.current = true;

      try {
        const response = await heartbeatStudySession(
          activeSession.id
        );

        const savedDuration =
          response.session?.duration_seconds;

        if (typeof savedDuration === "number") {
          setElapsedSeconds((previous) =>
            Math.max(previous, savedDuration)
          );
        }

      } catch (err) {
        setTimerError(
          err.response?.data?.detail ||
          "Unable to save study time. Check your connection."
        );

      } finally {
        heartbeatInFlight.current = false;
      }
    };

    const interval = setInterval(sendHeartbeat, 15000);

    return () => clearInterval(interval);
  }, [activeSession]);


  // ============================================
  // REFRESH STUDY STATISTICS
  // ============================================

  const refreshStudyStats = async () => {
    try {
      const response = await getStudyStatistics();
      setStudyStats(response.statistics);

    } catch (err) {
      console.error(
        "Unable to refresh study statistics:",
        err
      );
    }
  };


  // ============================================
  // START STUDY SESSION
  // ============================================

  const handleStartSession = async () => {
    setTimerLoading(true);
    setTimerError("");
    setTimerMessage("");

    try {
      const response = await startStudySession();
      const session = response.session;

      setActiveSession(session);
      setRecoverySession(null);
      setElapsedSeconds(session.duration_seconds || 0);

      setTimerMessage(
        "Your study session has started. Keep going!"
      );

    } catch (err) {
      setTimerError(
        err.response?.data?.detail ||
        "Unable to start your study session."
      );

    } finally {
      setTimerLoading(false);
    }
  };


  // ============================================
  // RESUME INTERRUPTED SESSION
  // ============================================

  const handleResumeSession = async () => {
    if (!recoverySession) return;

    setTimerLoading(true);
    setTimerError("");
    setTimerMessage("");

    try {
      const response = await resumeStudySession(
        recoverySession.id
      );

      const session = response.session;

      setActiveSession(session);
      setRecoverySession(null);
      setElapsedSeconds(session.duration_seconds || 0);

      setTimerMessage(
        "Your previous study session has resumed."
      );

    } catch (err) {
      setTimerError(
        err.response?.data?.detail ||
        "Unable to resume your study session."
      );

    } finally {
      setTimerLoading(false);
    }
  };


  // ============================================
  // FINISH STUDY SESSION
  // ============================================

  const handleFinishSession = async () => {
    const sessionToFinish =
      activeSession || recoverySession;

    if (!sessionToFinish) return;

    setTimerLoading(true);
    setTimerError("");
    setTimerMessage("");

    try {
      await finishStudySession(sessionToFinish.id);

      setActiveSession(null);
      setRecoverySession(null);

      setTimerMessage(
        `Study session completed! You studied for ${formatDuration(
          elapsedSeconds
        )}.`
      );

      await refreshStudyStats();

    } catch (err) {
      setTimerError(
        err.response?.data?.detail ||
        "Unable to finish your study session."
      );

    } finally {
      setTimerLoading(false);
    }
  };


  // ============================================
  // TASK STATISTICS
  // ============================================

  const completedTasks = tasks.filter(
    (task) => task.completed
  ).length;

  const pendingTasks = tasks.length - completedTasks;

  const progress = tasks.length
    ? Math.round(
        (completedTasks / tasks.length) * 100
      )
    : 0;

  const todayTasks = tasks.filter(
    (task) =>
      task.date === todayString() && !task.completed
  ).length;


  // ============================================
  // TASK FILTERING
  // ============================================

  const filteredTasks = useMemo(() => {
    let result = [...tasks];

    if (filter === "today") {
      result = result.filter(
        (task) => task.date === todayString()
      );

    } else if (filter === "upcoming") {
      result = result.filter(
        (task) =>
          task.date > todayString() && !task.completed
      );

    } else if (filter === "completed") {
      result = result.filter(
        (task) => task.completed
      );

    } else if (filter === "pending") {
      result = result.filter(
        (task) => !task.completed
      );
    }

    return result.sort((a, b) => {
      if (a.completed !== b.completed) {
        return Number(a.completed) - Number(b.completed);
      }

      return (
        a.date.localeCompare(b.date) ||
        a.time.localeCompare(b.time)
      );
    });

  }, [tasks, filter]);


  // ============================================
  // ADD TASK — POSTGRESQL
  // ============================================

  const handleAddTask = async (event) => {
    event.preventDefault();

    setError("");
    setTaskMessage("");

    if (!form.title.trim() || !form.subject.trim()) {
      setError(
        "Please enter a task title and subject."
      );
      return;
    }

    if (taskRequestInFlight.current) return;

    taskRequestInFlight.current = true;
    setTaskSaving(true);

    try {
      const payload = {
        title: form.title.trim(),
        subject: form.subject.trim(),
        date: form.date,
        time: form.time,
        priority: form.priority,
        completed: false,
      };

      const response = await createStudyTask(payload);

      const savedTask = normalizeTask(
        response.task || response
      );

      setTasks((previous) => [
        ...previous,
        savedTask,
      ]);

      setForm(initialForm);
      setShowForm(false);

      setTaskMessage("Study task saved successfully.");

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to save your task. Please try again."
      );

    } finally {
      taskRequestInFlight.current = false;
      setTaskSaving(false);
    }
  };


  // ============================================
  // TOGGLE TASK — POSTGRESQL
  // ============================================

  const toggleTask = async (id) => {
    const task = tasks.find(
      (item) => item.id === id
    );

    if (!task) return;

    setError("");
    setTaskMessage("");

    const updatedCompleted = !task.completed;

    try {
      const response = await updateStudyTask(id, {
        completed: updatedCompleted,
      });

      const savedTask = normalizeTask(
        response.task || {
          ...task,
          completed: updatedCompleted,
        }
      );

      setTasks((previous) =>
        previous.map((item) =>
          item.id === id ? savedTask : item
        )
      );

      setTaskMessage(
        updatedCompleted
          ? "Task marked as completed."
          : "Task moved back to pending."
      );

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to update this task."
      );
    }
  };


  // ============================================
  // DELETE TASK — POSTGRESQL
  // ============================================

  const deleteTask = async (id) => {
    setError("");
    setTaskMessage("");

    try {
      await deleteStudyTask(id);

      setTasks((previous) =>
        previous.filter((task) => task.id !== id)
      );

      setTaskMessage("Study task deleted successfully.");

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to delete this task."
      );
    }
  };


  // ============================================
  // FILTER OPTIONS
  // ============================================

  const filters = [
    { id: "all", label: "All tasks" },
    { id: "today", label: "Today" },
    { id: "upcoming", label: "Upcoming" },
    { id: "pending", label: "Pending" },
    { id: "completed", label: "Completed" },
  ];


  // ============================================
  // RENDER
  // ============================================

  return (
    <div className="min-h-screen bg-[#F7F7F0]">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* HEADER */}

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">

          <div>
            <p className="text-sm font-semibold tracking-wider text-[#84917A] uppercase">
              Personal Productivity
            </p>

            <h1 className="text-3xl font-bold text-[#303A2E] mt-2">
              Study Planner
            </h1>

            <p className="text-[#788174] mt-2">
              Plan your learning, manage deadlines and stay consistent.
            </p>
          </div>

          <button
            onClick={() => {
              setError("");
              setTaskMessage("");
              setShowForm(true);
            }}
            className="flex items-center justify-center gap-2 bg-[#687B5D] hover:bg-[#56684C] text-white px-5 py-3 rounded-xl font-medium transition"
          >
            <Plus size={19} />
            Add study task
          </button>

        </div>


        {/* TASK NOTIFICATIONS */}

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-100 text-sm text-rose-700">
            {error}
          </div>
        )}

        {taskMessage && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100 text-sm text-emerald-700">
            {taskMessage}
          </div>
        )}


        {/* TASK SUMMARY CARDS */}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

          <SummaryCard
            title="Total tasks"
            value={tasks.length}
            icon={<ListTodo size={21} />}
          />

          <SummaryCard
            title="Completed"
            value={completedTasks}
            icon={<CheckCircle2 size={21} />}
          />

          <SummaryCard
            title="Pending"
            value={pendingTasks}
            icon={<Target size={21} />}
          />

          <SummaryCard
            title="Due today"
            value={todayTasks}
            icon={<CalendarDays size={21} />}
          />

        </div>


        {/* PERSISTENT STUDY TIMER */}

        <section className="bg-white border border-[#E3E7DC] rounded-2xl p-6 md:p-8 shadow-sm">

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">

            <div>
              <div className="flex items-center gap-2 text-[#84917A]">
                <Clock size={18} />

                <p className="text-sm font-semibold uppercase tracking-wider">
                  Focus Session
                </p>
              </div>

              <h2 className="text-xl font-bold text-[#303A2E] mt-3">
                Your study timer
              </h2>

              <p className="text-sm text-[#84917A] mt-1">
                Track your actual study time and build consistency.
              </p>
            </div>

            <div className="flex items-center gap-2 text-sm text-[#84917A]">

              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  activeSession
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-[#B8C0B0]"
                }`}
              />

              {activeSession
                ? "Session active"
                : "Ready to focus"}

            </div>

          </div>


          {/* TIMER DISPLAY */}

          <div className="mt-8 bg-[#F5F7F1] border border-[#E3E7DC] rounded-2xl p-6 text-center">

            <p className="text-xs uppercase tracking-[0.2em] font-semibold text-[#84917A]">
              Time studied
            </p>

            <div className="text-4xl sm:text-6xl font-bold text-[#526D50] tracking-wider tabular-nums mt-4">
              {formatDuration(elapsedSeconds)}
            </div>

            <p className="text-sm text-[#84917A] mt-3">
              {activeSession
                ? "Stay focused. Your study time is being saved."
                : recoverySession
                ? "An unfinished session is waiting for you."
                : "Start a session whenever you're ready."}
            </p>


            {/* TIMER CONTROLS */}

            <div className="flex flex-wrap items-center justify-center gap-3 mt-7">

              {!activeSession && !recoverySession && (
                <button
                  onClick={handleStartSession}
                  disabled={timerLoading}
                  className="flex items-center gap-2 bg-[#687B5D] hover:bg-[#56684C] disabled:opacity-50 text-white px-7 py-3 rounded-xl font-semibold transition"
                >
                  <Play size={18} />
                  {timerLoading
                    ? "Starting..."
                    : "Start studying"}
                </button>
              )}


              {activeSession && (
                <button
                  onClick={handleFinishSession}
                  disabled={timerLoading}
                  className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-7 py-3 rounded-xl font-semibold transition"
                >
                  <Square size={17} />
                  {timerLoading
                    ? "Saving..."
                    : "Finish session"}
                </button>
              )}


              {recoverySession && !activeSession && (
                <>
                  <button
                    onClick={handleResumeSession}
                    disabled={timerLoading}
                    className="flex items-center gap-2 bg-[#687B5D] hover:bg-[#56684C] disabled:opacity-50 text-white px-6 py-3 rounded-xl font-semibold transition"
                  >
                    <RefreshCw size={18} />
                    {timerLoading
                      ? "Resuming..."
                      : "Resume session"}
                  </button>

                  <button
                    onClick={handleFinishSession}
                    disabled={timerLoading}
                    className="flex items-center gap-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white px-6 py-3 rounded-xl font-semibold transition"
                  >
                    <Square size={17} />
                    Finish old session
                  </button>
                </>
              )}

            </div>

          </div>


          {/* TIMER MESSAGES */}

          {timerError && (
            <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-100 text-sm text-rose-700">
              {timerError}
            </div>
          )}

          {timerMessage && (
            <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-100 text-sm text-emerald-700">
              {timerMessage}
            </div>
          )}

          {recoverySession && !activeSession && (
            <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-100 text-sm text-amber-800">

              <p className="font-semibold">
                Interrupted study session detected
              </p>

              <p className="mt-1">
                Your previously saved study time is{" "}
                {formatDuration(
                  recoverySession.duration_seconds
                )}.
                Resume to continue, or finish the old session.
              </p>

            </div>
          )}


          {/* STUDY ANALYTICS */}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-7">

            <TimerStat
              label="Total sessions"
              value={studyStats?.total_sessions ?? 0}
            />

            <TimerStat
              label="Total study hours"
              value={studyStats?.total_study_hours ?? 0}
            />

            <TimerStat
              label="Today's minutes"
              value={studyStats?.today_study_minutes ?? 0}
            />

            <div className="bg-[#F5F7F1] rounded-xl p-4">

              <div className="flex items-center gap-2 text-[#84917A]">
                <Flame size={17} />
                <p className="text-xs font-medium">
                  Current streak
                </p>
              </div>

              <p className="text-xl font-bold text-[#526D50] mt-2">
                {studyStats?.current_streak_days ?? 0} days
              </p>

            </div>

          </div>

          <p className="text-xs text-[#9AA68F] mt-5">
            Study sessions are saved to your account and can be recovered after interruptions.
          </p>

        </section>


        {/* TASK PROGRESS */}

        <section className="bg-white border border-[#E3E7DC] rounded-2xl p-6 shadow-sm">

          <div className="flex justify-between items-center gap-4">

            <div>
              <h2 className="font-bold text-lg text-[#303A2E]">
                Your study progress
              </h2>

              <p className="text-sm text-[#84917A] mt-1">
                Keep completing tasks to reach your goals.
              </p>
            </div>

            <div className="text-2xl font-bold text-[#526D50]">
              {progress}%
            </div>

          </div>

          <div className="w-full h-3 bg-[#EDF0E8] rounded-full mt-5 overflow-hidden">

            <div
              className="h-full bg-[#78916E] rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />

          </div>

          <p className="text-xs text-[#84917A] mt-3">
            {completedTasks} of {tasks.length} tasks completed
          </p>

        </section>


        {/* ADD TASK FORM */}

        {showForm && (
          <section className="bg-white border border-[#E3E7DC] rounded-2xl p-6 shadow-sm">

            <div className="flex justify-between items-center mb-5">

              <h2 className="text-xl font-bold text-[#303A2E]">
                Create a study task
              </h2>

              <button
                onClick={() => setShowForm(false)}
                className="text-[#84917A] hover:text-rose-600"
                aria-label="Close task form"
              >
                <X size={22} />
              </button>

            </div>

            <form
              onSubmit={handleAddTask}
              className="space-y-5"
            >

              <div>
                <label className="block text-sm font-medium text-[#596353] mb-2">
                  Task title
                </label>

                <input
                  value={form.title}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      title: event.target.value,
                    })
                  }
                  placeholder="e.g. Revise fluid mechanics"
                  className="w-full rounded-xl border border-[#E3E7DC] bg-[#FAFBF7] px-4 py-3 outline-none focus:border-[#78916E]"
                  required
                />
              </div>


              <div>
                <label className="block text-sm font-medium text-[#596353] mb-2">
                  Subject
                </label>

                <input
                  value={form.subject}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      subject: event.target.value,
                    })
                  }
                  placeholder="e.g. Aerodynamics"
                  className="w-full rounded-xl border border-[#E3E7DC] bg-[#FAFBF7] px-4 py-3 outline-none focus:border-[#78916E]"
                  required
                />
              </div>


              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

                <div>
                  <label className="block text-sm font-medium text-[#596353] mb-2">
                    Study date
                  </label>

                  <input
                    type="date"
                    min={todayString()}
                    value={form.date}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        date: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#E3E7DC] bg-[#FAFBF7] px-3 py-3 outline-none focus:border-[#78916E]"
                    required
                  />
                </div>


                <div>
                  <label className="block text-sm font-medium text-[#596353] mb-2">
                    Study time
                  </label>

                  <input
                    type="time"
                    value={form.time}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        time: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#E3E7DC] bg-[#FAFBF7] px-3 py-3 outline-none focus:border-[#78916E]"
                    required
                  />
                </div>


                <div>
                  <label className="block text-sm font-medium text-[#596353] mb-2">
                    Priority
                  </label>

                  <select
                    value={form.priority}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        priority: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[#E3E7DC] bg-[#FAFBF7] px-3 py-3 outline-none focus:border-[#78916E]"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

              </div>


              {error && (
                <p className="text-sm text-rose-600">
                  {error}
                </p>
              )}


              <div className="flex flex-wrap gap-3">

                <button
                  type="submit"
                  disabled={taskSaving}
                  className="bg-[#687B5D] text-white px-6 py-3 rounded-xl hover:bg-[#56684C] disabled:opacity-50 transition"
                >
                  {taskSaving ? "Saving..." : "Save task"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  disabled={taskSaving}
                  className="bg-[#F0F2EB] text-[#596353] px-6 py-3 rounded-xl hover:bg-[#E5EADF] transition"
                >
                  Cancel
                </button>

              </div>

            </form>

          </section>
        )}


        {/* TASK LIST */}

        <section className="space-y-5">

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">

            <div>
              <h2 className="text-xl font-bold text-[#303A2E]">
                Your study schedule
              </h2>

              <p className="text-sm text-[#84917A] mt-1">
                Manage your upcoming academic activities.
              </p>
            </div>


            <div className="flex gap-2 flex-wrap">

              {filters.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setFilter(item.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium transition ${
                    filter === item.id
                      ? "bg-[#687B5D] text-white"
                      : "bg-white border border-[#E3E7DC] text-[#788174] hover:bg-[#EDF1E8]"
                  }`}
                >
                  {item.label}
                </button>
              ))}

            </div>

          </div>


          {tasksLoading ? (

            <div className="bg-white border border-[#E3E7DC] rounded-2xl p-12 text-center">

              <RefreshCw
                size={30}
                className="mx-auto text-[#78916E] animate-spin"
              />

              <p className="text-sm text-[#788174] mt-4">
                Loading your saved study tasks...
              </p>

            </div>

          ) : filteredTasks.length === 0 ? (

            <div className="bg-white border border-[#E3E7DC] rounded-2xl p-12 text-center">

              <CalendarDays
                size={42}
                className="mx-auto text-[#9AA68F]"
              />

              <h3 className="text-lg font-semibold text-[#303A2E] mt-4">
                No tasks here yet
              </h3>

              <p className="text-sm text-[#788174] mt-2">
                Add a study task to start organizing your schedule.
              </p>

              <button
                onClick={() => {
                  setError("");
                  setShowForm(true);
                }}
                className="mt-5 text-sm font-semibold text-[#687B5D] hover:underline"
              >
                + Create your first task
              </button>

            </div>

          ) : (

            <div className="space-y-3">

              {filteredTasks.map((task) => (

                <div
                  key={task.id}
                  className={`bg-white border border-[#E3E7DC] rounded-2xl p-5 flex items-start gap-4 shadow-sm ${
                    task.completed ? "opacity-70" : ""
                  }`}
                >

                  <button
                    onClick={() => toggleTask(task.id)}
                    className="mt-1 shrink-0"
                    aria-label={
                      task.completed
                        ? "Mark task pending"
                        : "Mark task complete"
                    }
                  >

                    {task.completed ? (
                      <CheckCircle2
                        size={23}
                        className="text-emerald-600"
                      />
                    ) : (
                      <Circle
                        size={23}
                        className="text-[#9AA68F] hover:text-[#526D50]"
                      />
                    )}

                  </button>


                  <div className="flex-1 min-w-0">

                    <div className="flex flex-wrap items-center gap-2">

                      <h3
                        className={`font-semibold text-[#303A2E] ${
                          task.completed ? "line-through" : ""
                        }`}
                      >
                        {task.title}
                      </h3>

                      <span
                        className={`text-xs px-2 py-1 rounded-full capitalize ${
                          priorityStyles[task.priority] ||
                          priorityStyles.medium
                        }`}
                      >
                        {task.priority}
                      </span>

                      {task.completed && (
                        <span className="text-xs bg-emerald-50 text-emerald-700 px-2 py-1 rounded-full">
                          Completed
                        </span>
                      )}

                    </div>


                    <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3 text-sm text-[#84917A]">

                      <span className="flex items-center gap-1">
                        <BookOpen size={15} />
                        {task.subject}
                      </span>

                      <span className="flex items-center gap-1">
                        <CalendarDays size={15} />
                        {formatDate(task.date)}
                      </span>

                      <span className="flex items-center gap-1">
                        <Clock size={15} />
                        {task.time}
                      </span>

                    </div>

                  </div>


                  <button
                    onClick={() => deleteTask(task.id)}
                    className="text-[#A1A89A] hover:text-rose-600 transition p-2"
                    aria-label="Delete task"
                  >
                    <Trash2 size={18} />
                  </button>

                </div>

              ))}

            </div>

          )}

        </section>


        {/* FOOTER */}

        <div className="flex items-center gap-2 text-xs text-[#84917A] pb-5">
          <TrendingUp size={15} />
          Your study tasks and study sessions are saved to your account.
        </div>

      </div>
    </div>
  );
}


// ============================================
// SUMMARY CARD COMPONENT
// ============================================

function SummaryCard({ title, value, icon }) {
  return (
    <div className="bg-white border border-[#E3E7DC] rounded-2xl p-5 shadow-sm">

      <div className="flex items-center justify-between">

        <p className="text-sm text-[#84917A] font-medium">
          {title}
        </p>

        <div className="h-10 w-10 rounded-xl bg-[#EDF1E8] flex items-center justify-center text-[#687B5D]">
          {icon}
        </div>

      </div>

      <p className="text-2xl font-bold text-[#303A2E] mt-4">
        {value}
      </p>

    </div>
  );
}


// ============================================
// TIMER STAT COMPONENT
// ============================================

function TimerStat({ label, value }) {
  return (
    <div className="bg-[#F5F7F1] rounded-xl p-4">

      <p className="text-xs font-medium text-[#84917A]">
        {label}
      </p>

      <p className="text-xl font-bold text-[#526D50] mt-2">
        {value}
      </p>

    </div>
  );
}
