
import { useEffect, useState } from "react";
import {
  Trophy,
  Target,
  ClipboardList,
  TrendingUp,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  LoaderCircle,
} from "lucide-react";

import {
  getQuizHistory,
  getQuizStatistics,
} from "../services/api";

function formatDate(value) {
  if (!value) return "Date unavailable";

  return new Date(value).toLocaleString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getScoreColor(percentage) {
  if (percentage >= 75) return "text-emerald-700";
  if (percentage >= 40) return "text-amber-700";
  return "text-rose-700";
}

export default function QuizHistory() {
  const [history, setHistory] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedQuiz, setExpandedQuiz] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [historyData, statsData] = await Promise.all([
        getQuizHistory(100),
        getQuizStatistics(),
      ]);

      setHistory(historyData.history || []);
      setStatistics(statsData.statistics || null);
    } catch (err) {
      console.error("Quiz history error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load quiz history. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleQuiz = (id) => {
    setExpandedQuiz((current) => current === id ? null : id);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F0] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#65745D]">
          <LoaderCircle className="animate-spin" size={24} />
          <span className="font-medium">Loading your learning history...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F0] px-5 py-8 md:px-9">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#84917A] uppercase tracking-wider">
              Learning Analytics
            </p>

            <h1 className="text-3xl font-bold text-[#303A2E] mt-2">
              Quiz History
            </h1>

            <p className="text-[#788174] mt-2">
              Track your attempts, review mistakes and measure your progress.
            </p>
          </div>

          <button
            onClick={loadData}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#687B5D] px-5 py-3 text-white hover:bg-[#56684C] transition"
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        {/* ERROR */}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">
            {error}
          </div>
        )}

        {/* STATISTICS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

          <StatCard
            title="Total Attempts"
            value={statistics?.total_attempts ?? 0}
            icon={<ClipboardList size={22} />}
          />

          <StatCard
            title="Average Score"
            value={`${statistics?.average_percentage ?? 0}%`}
            icon={<TrendingUp size={22} />}
          />

          <StatCard
            title="Best Score"
            value={`${statistics?.best_percentage ?? 0}%`}
            icon={<Trophy size={22} />}
          />

          <StatCard
            title="Correct Answers"
            value={`${statistics?.total_correct_answers ?? 0}/${statistics?.total_questions_answered ?? 0}`}
            icon={<Target size={22} />}
          />

        </div>

        {/* HISTORY */}
        <section className="space-y-4">

          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#303A2E]">
              Previous Attempts
            </h2>

            <span className="text-sm text-[#84917A]">
              {history.length} attempts
            </span>
          </div>

          {history.length === 0 ? (
            <div className="rounded-2xl border border-[#E3E7DC] bg-white p-12 text-center">
              <ClipboardList
                size={42}
                className="mx-auto text-[#9AA68F]"
              />

              <h3 className="text-lg font-semibold text-[#303A2E] mt-4">
                No quiz attempts yet
              </h3>

              <p className="text-sm text-[#788174] mt-2">
                Complete a practice quiz to see your learning history here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">

              {history.map((attempt) => {
                const expanded = expandedQuiz === attempt.id;

                return (
                  <div
                    key={attempt.id}
                    className="rounded-2xl border border-[#E3E7DC] bg-white overflow-hidden shadow-sm"
                  >
                    <button
                      onClick={() => toggleQuiz(attempt.id)}
                      className="w-full p-5 text-left hover:bg-[#FAFBF7] transition"
                    >
                      <div className="flex flex-col md:flex-row md:items-center gap-4">

                        <div className="h-12 w-12 rounded-xl bg-[#EDF1E8] flex items-center justify-center text-[#687B5D] shrink-0">
                          <FileText size={23} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-[#303A2E] truncate">
                            {attempt.filename}
                          </h3>

                          <div className="flex flex-wrap gap-x-4 gap-y-2 mt-2 text-xs text-[#84917A]">

                            <span className="flex items-center gap-1">
                              <Clock size={13} />
                              {formatDate(attempt.created_at)}
                            </span>

                            <span className="capitalize">
                              {attempt.difficulty} difficulty
                            </span>

                            <span className="uppercase">
                              {attempt.provider}
                            </span>

                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-5">

                          <div className="text-right">
                            <p className={`text-2xl font-bold ${getScoreColor(attempt.percentage)}`}>
                              {attempt.percentage}%
                            </p>

                            <p className="text-xs text-[#84917A]">
                              {attempt.score}/{attempt.total_questions} correct
                            </p>
                          </div>

                          {expanded ? (
                            <ChevronUp className="text-[#84917A]" />
                          ) : (
                            <ChevronDown className="text-[#84917A]" />
                          )}

                        </div>
                      </div>
                    </button>

                    {/* ANSWER REVIEW */}
                    {expanded && (
                      <div className="border-t border-[#E8EBE3] bg-[#FAFBF7] p-5 space-y-4">

                        <h4 className="font-semibold text-[#303A2E]">
                          Answer Review
                        </h4>

                        {(attempt.results || []).map((result) => (
                          <div
                            key={result.question_number}
                            className="rounded-xl border border-[#E3E7DC] bg-white p-4"
                          >
                            <div className="flex items-start gap-3">

                              {result.is_correct ? (
                                <CheckCircle2
                                  className="text-emerald-600 shrink-0 mt-1"
                                  size={19}
                                />
                              ) : (
                                <XCircle
                                  className="text-rose-600 shrink-0 mt-1"
                                  size={19}
                                />
                              )}

                              <div className="flex-1">
                                <p className="font-medium text-[#303A2E]">
                                  Q{result.question_number}. {result.question}
                                </p>

                                <p className="text-sm mt-3 text-[#788174]">
                                  Your answer:{" "}
                                  <span className="font-semibold">
                                    {result.student_answer || "Not answered"}
                                  </span>
                                </p>

                                <p className="text-sm mt-1 text-[#788174]">
                                  Correct answer:{" "}
                                  <span className="font-semibold text-emerald-700">
                                    {result.correct_answer}
                                  </span>
                                </p>

                                <div className="mt-3 rounded-lg bg-[#F2F5ED] p-3">
                                  <p className="text-xs font-semibold uppercase tracking-wide text-[#687B5D]">
                                    Explanation
                                  </p>

                                  <p className="text-sm text-[#596353] mt-1">
                                    {result.explanation}
                                  </p>
                                </div>

                                {result.source_pages?.length > 0 && (
                                  <p className="text-xs text-[#84917A] mt-3">
                                    Source pages: {result.source_pages.join(", ")}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}

                      </div>
                    )}
                  </div>
                );
              })}

            </div>
          )}

        </section>
      </div>
    </div>
  );
}


function StatCard({ title, value, icon }) {
  return (
    <div className="rounded-2xl border border-[#E3E7DC] bg-white p-5 shadow-sm">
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
