
import { useEffect, useState } from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";

import {
  getDocuments,
  generateDocumentQuiz,
  submitQuiz,
} from "../services/api";


const formatTime = (seconds) => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;
};


function PracticeQuiz() {
  // ============================================
  // STATE
  // ============================================

  const [documents, setDocuments] = useState([]);
  const [selectedDocument, setSelectedDocument] = useState("");

  const [questionCount, setQuestionCount] = useState(10);
  const [difficulty, setDifficulty] = useState("mixed");

  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestion, setCurrentQuestion] = useState(0);

  const [results, setResults] = useState(null);
  const [timeLeft, setTimeLeft] = useState(15 * 60);


  // ============================================
  // LOAD DOCUMENT LIBRARY
  // ============================================

  const loadDocuments = async () => {
    try {
      setLoadingDocuments(true);
      setError("");

      const response = await getDocuments();

      const loadedDocuments = response.documents || [];

      setDocuments(loadedDocuments);

      if (loadedDocuments.length > 0) {
        setSelectedDocument((previous) => {
          const stillExists = loadedDocuments.some(
            (document) => document.document_id === previous
          );

          return stillExists
            ? previous
            : loadedDocuments[0].document_id;
        });
      } else {
        setSelectedDocument("");
      }
    } catch (err) {
      console.error("Document loading failed:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load your documents. Please check the backend."
      );
    } finally {
      setLoadingDocuments(false);
    }
  };


  useEffect(() => {
    loadDocuments();
  }, []);


  // ============================================
  // TIMER
  // ============================================

  useEffect(() => {
    if (!quiz || results || submitting) {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((previous) => Math.max(previous - 1, 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [quiz, results, submitting]);


  // Automatically submit when timer expires.
  useEffect(() => {
    if (quiz && timeLeft === 0 && !results && !submitting) {
      handleSubmitQuiz();
    }
  }, [timeLeft, quiz, results, submitting]);


  // ============================================
  // GENERATE QUIZ
  // ============================================

  const handleGenerateQuiz = async () => {
    if (!selectedDocument) {
      setError("Please select a document first.");
      return;
    }

    try {
      setGenerating(true);
      setError("");
      setSuccess("");
      setQuiz(null);
      setResults(null);
      setAnswers({});
      setCurrentQuestion(0);
      setTimeLeft(15 * 60);

      const response = await generateDocumentQuiz(
        selectedDocument,
        "openai",
        questionCount,
        difficulty
      );

      if (!response.questions || response.questions.length === 0) {
        throw new Error("No questions were generated.");
      }

      setQuiz(response);

      if (response.total_questions < questionCount) {
        setSuccess(
          `Generated ${response.total_questions} questions. The document did not contain enough material for ${questionCount}.`
        );
      }
    } catch (err) {
      console.error("Quiz generation failed:", err);

      setError(
        err.response?.data?.detail ||
        err.message ||
        "Unable to generate quiz. Please try again."
      );
    } finally {
      setGenerating(false);
    }
  };


  // ============================================
  // SELECT ANSWER
  // ============================================

  const handleSelectAnswer = (option) => {
    if (!quiz || results || submitting) return;

    const question = quiz.questions[currentQuestion];

    setAnswers((previous) => ({
      ...previous,
      [String(question.question_number)]: option,
    }));
  };


  // ============================================
  // SUBMIT QUIZ
  // ============================================

  const handleSubmitQuiz = async () => {
    if (!quiz || results || submitting) return;

    try {
      setSubmitting(true);
      setError("");

      const response = await submitQuiz(
        quiz.quiz_id,
        answers
      );

      setResults(response);
    } catch (err) {
      console.error("Quiz submission failed:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to submit quiz. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };


  // ============================================
  // START NEW QUIZ
  // ============================================

  const handleNewQuiz = () => {
    setQuiz(null);
    setResults(null);
    setAnswers({});
    setCurrentQuestion(0);
    setError("");
    setSuccess("");
    setTimeLeft(15 * 60);
  };


  // ============================================
  // DERIVED VALUES
  // ============================================

  const questions = quiz?.questions || [];

  const activeQuestion = questions[currentQuestion];

  const answeredCount = Object.keys(answers).length;

  const progress = questions.length
    ? ((currentQuestion + 1) / questions.length) * 100
    : 0;

  const percentage = results?.percentage || 0;


  // ============================================
  // RESULTS SCREEN
  // ============================================

  if (results) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">

        <div className="flex items-center gap-2 text-[#54765A]">
          <Trophy size={19} />
          <span className="text-sm font-semibold">
            Quiz Completed
          </span>
        </div>

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-3xl p-8 text-center">

          <div className="w-20 h-20 mx-auto rounded-full bg-[#E8F0E6] flex items-center justify-center">
            <Trophy size={38} className="text-[#54765A]" />
          </div>

          <h1 className="text-3xl font-bold text-[#344B3B] mt-5">
            Your Results
          </h1>

          <p className="text-[#85877D] mt-2">
            Great effort! Here's how you performed.
          </p>

          <div className="mt-8">
            <div className="text-6xl font-bold text-[#54765A]">
              {percentage}%
            </div>

            <p className="text-[#85877D] mt-2">
              {results.score} correct out of {results.total_questions} questions
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-8">

            <div className="bg-[#F4F1E9] rounded-2xl p-4">
              <CheckCircle2 className="mx-auto text-green-600" />
              <p className="text-2xl font-bold text-[#344B3B] mt-2">
                {results.score}
              </p>
              <p className="text-sm text-[#85877D]">
                Correct
              </p>
            </div>

            <div className="bg-[#F4F1E9] rounded-2xl p-4">
              <XCircle className="mx-auto text-red-500" />
              <p className="text-2xl font-bold text-[#344B3B] mt-2">
                {results.total_questions - results.score}
              </p>
              <p className="text-sm text-[#85877D]">
                Incorrect / Unanswered
              </p>
            </div>

            <div className="bg-[#F4F1E9] rounded-2xl p-4 col-span-2 sm:col-span-1">
              <Target className="mx-auto text-[#54765A]" />
              <p className="text-2xl font-bold text-[#344B3B] mt-2">
                {results.total_questions}
              </p>
              <p className="text-sm text-[#85877D]">
                Total Questions
              </p>
            </div>

          </div>

          <button
            onClick={handleNewQuiz}
            className="mt-8 inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-[#54765A] text-white font-semibold hover:bg-[#45634B] transition"
          >
            <RotateCcw size={18} />
            Start Another Quiz
          </button>

        </div>


        {/* ANSWER REVIEW */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-3xl p-6 sm:p-8">

          <h2 className="text-xl font-bold text-[#344B3B] mb-6">
            Review Your Answers
          </h2>

          <div className="space-y-5">

            {results.results.map((item) => (
              <div
                key={item.question_number}
                className="border border-[#E5E0D5] rounded-2xl p-5"
              >

                <div className="flex items-start gap-3">

                  {item.is_correct ? (
                    <CheckCircle2
                      className="text-green-600 mt-1 shrink-0"
                      size={20}
                    />
                  ) : (
                    <XCircle
                      className="text-red-500 mt-1 shrink-0"
                      size={20}
                    />
                  )}

                  <div className="flex-1 min-w-0">

                    <h3 className="font-semibold text-[#344B3B]">
                      Q{item.question_number}. {item.question}
                    </h3>

                    <p className="text-sm mt-3 text-[#77796F]">
                      Your answer:{" "}
                      <span className="font-semibold text-[#344B3B]">
                        {item.student_answer || "Not answered"}
                      </span>
                    </p>

                    <p className="text-sm mt-1 text-green-700">
                      Correct answer: {item.correct_answer}
                    </p>

                    <div className="mt-4 bg-[#F4F1E9] rounded-xl p-4">
                      <p className="text-sm font-semibold text-[#344B3B] mb-1">
                        Explanation
                      </p>

                      <p className="text-sm text-[#6F756C] leading-relaxed">
                        {item.explanation}
                      </p>

                      {item.source_pages?.length > 0 && (
                        <p className="text-xs text-[#54765A] mt-3">
                          Source pages: {item.source_pages.join(", ")}
                        </p>
                      )}
                    </div>

                  </div>

                </div>

              </div>
            ))}

          </div>
        </div>

      </div>
    );
  }


  // ============================================
  // QUIZ CONFIGURATION SCREEN
  // ============================================

  if (!quiz) {
    return (
      <div className="max-w-5xl mx-auto space-y-7">

        <div>
          <div className="flex items-center gap-2 text-[#54765A] mb-3">
            <Sparkles size={18} />
            <span className="text-sm font-semibold">
              AI-Powered Learning
            </span>
          </div>

          <h1 className="text-3xl font-bold text-[#344B3B]">
            Practice Quiz
          </h1>

          <p className="text-[#85877D] mt-2">
            Test your knowledge with AI-generated questions from your study materials.
          </p>
        </div>


        {/* QUIZ INTRODUCTION */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-3xl p-7">

          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-[#E8F0E6] rounded-2xl flex items-center justify-center">
              <Brain size={28} className="text-[#54765A]" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-[#344B3B]">
                Create Your Practice Quiz
              </h2>

              <p className="text-sm text-[#85877D] mt-1">
                Choose a document and customize your test.
              </p>
            </div>
          </div>


          {/* DOCUMENT SELECT */}

          <div className="mt-8">

            <label className="block text-sm font-semibold text-[#344B3B] mb-2">
              Select Study Material
            </label>

            {loadingDocuments ? (
              <div className="flex items-center gap-2 text-[#85877D] py-4">
                <Loader2 size={18} className="animate-spin" />
                Loading your documents...
              </div>
            ) : documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#C8D6C4] p-6 text-center">
                <FileText size={30} className="mx-auto text-[#54765A]" />

                <p className="font-semibold text-[#344B3B] mt-3">
                  No documents found
                </p>

                <p className="text-sm text-[#85877D] mt-1">
                  Upload a PDF in My Documents before creating a quiz.
                </p>

              </div>
            ) : (
              <select
                value={selectedDocument}
                onChange={(event) => setSelectedDocument(event.target.value)}
                className="w-full rounded-xl border border-[#E5E0D5] bg-[#F9F7F0] p-4 text-[#344B3B] outline-none focus:border-[#54765A]"
              >
                {documents.map((document) => (
                  <option
                    key={document.document_id}
                    value={document.document_id}
                  >
                    {document.filename} ({document.pages_processed} pages)
                  </option>
                ))}
              </select>
            )}

          </div>


          {/* QUESTION COUNT */}

          <div className="mt-7">

            <label className="block text-sm font-semibold text-[#344B3B] mb-3">
              Number of Questions
            </label>

            <div className="grid grid-cols-3 gap-3">

              {[5, 10, 20].map((count) => (
                <button
                  key={count}
                  onClick={() => setQuestionCount(count)}
                  className={`rounded-xl border p-4 font-semibold transition ${
                    questionCount === count
                      ? "bg-[#E8F0E6] border-[#54765A] text-[#344B3B]"
                      : "bg-[#F9F7F0] border-[#E5E0D5] text-[#77796F] hover:border-[#A8BBA4]"
                  }`}
                >
                  {count}
                </button>
              ))}

            </div>

          </div>


          {/* DIFFICULTY */}

          <div className="mt-7">

            <label className="block text-sm font-semibold text-[#344B3B] mb-3">
              Difficulty Level
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">

              {[
                { value: "easy", label: "Easy" },
                { value: "medium", label: "Medium" },
                { value: "hard", label: "Hard" },
                { value: "mixed", label: "Mixed" },
              ].map((item) => (
                <button
                  key={item.value}
                  onClick={() => setDifficulty(item.value)}
                  className={`rounded-xl border p-4 text-sm font-semibold transition ${
                    difficulty === item.value
                      ? "bg-[#E8F0E6] border-[#54765A] text-[#344B3B]"
                      : "bg-[#F9F7F0] border-[#E5E0D5] text-[#77796F] hover:border-[#A8BBA4]"
                  }`}
                >
                  {item.label}
                </button>
              ))}

            </div>

          </div>


          {/* TIMER INFORMATION */}

          <div className="mt-7 flex items-center gap-3 bg-[#F4F1E9] rounded-xl p-4">
            <Clock size={21} className="text-[#54765A]" />

            <div>
              <p className="font-semibold text-sm text-[#344B3B]">
                15-minute quiz timer
              </p>

              <p className="text-xs text-[#85877D] mt-1">
                The timer starts when your quiz is generated.
              </p>
            </div>
          </div>


          {/* ERRORS */}

          {error && (
            <div className="mt-5 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-5 bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-700">
              {success}
            </div>
          )}


          {/* GENERATE BUTTON */}

          <button
            onClick={handleGenerateQuiz}
            disabled={
              generating ||
              loadingDocuments ||
              documents.length === 0 ||
              !selectedDocument
            }
            className="w-full mt-7 flex items-center justify-center gap-2 rounded-xl bg-[#54765A] text-white font-semibold p-4 hover:bg-[#45634B] disabled:opacity-50 disabled:cursor-not-allowed transition"
          >

            {generating ? (
              <>
                <Loader2 size={19} className="animate-spin" />
                Generating Your Quiz...
              </>
            ) : (
              <>
                <Sparkles size={19} />
                Generate Practice Quiz
              </>
            )}

          </button>

        </div>

      </div>
    );
  }


  // ============================================
  // ACTIVE QUIZ SCREEN
  // ============================================

  return (
    <div className="max-w-5xl mx-auto space-y-6">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <p className="text-sm text-[#54765A] font-semibold">
            Practice Session
          </p>

          <h1 className="text-2xl font-bold text-[#344B3B] mt-1">
            Test Your Knowledge
          </h1>

          <p className="text-sm text-[#85877D] mt-1">
            Question {currentQuestion + 1} of {questions.length}
          </p>
        </div>

        <div className={`flex items-center gap-2 rounded-xl px-4 py-3 font-bold ${
          timeLeft <= 60
            ? "bg-red-50 text-red-600"
            : "bg-[#E8F0E6] text-[#54765A]"
        }`}>
          <Clock size={19} />
          {formatTime(timeLeft)}
        </div>

      </div>


      {/* PROGRESS BAR */}

      <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-5">

        <div className="flex justify-between text-sm mb-3">
          <span className="font-semibold text-[#344B3B]">
            Quiz Progress
          </span>

          <span className="text-[#85877D]">
            {answeredCount}/{questions.length} answered
          </span>
        </div>

        <div className="h-2 bg-[#EAE7DE] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#54765A] rounded-full transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>

      </div>


      {/* QUESTION CARD */}

      <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-3xl p-6 sm:p-9">

        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">

          <span className="text-sm font-semibold text-[#54765A]">
            Question {currentQuestion + 1}
          </span>

          <span className="text-xs font-semibold uppercase tracking-wide rounded-full px-3 py-1.5 bg-[#E8F0E6] text-[#54765A]">
            {activeQuestion.difficulty}
          </span>

        </div>


        <h2 className="text-xl sm:text-2xl font-bold text-[#344B3B] leading-relaxed">
          {activeQuestion.question}
        </h2>


        {/* OPTIONS */}

        <div className="space-y-3 mt-8">

          {Object.entries(activeQuestion.options).map(
            ([key, value]) => {

              const selected =
                answers[String(activeQuestion.question_number)] === key;

              return (
                <button
                  key={key}
                  onClick={() => handleSelectAnswer(key)}
                  className={`w-full flex items-start gap-4 rounded-2xl border p-4 sm:p-5 text-left transition ${
                    selected
                      ? "bg-[#E8F0E6] border-[#54765A]"
                      : "bg-[#F9F7F0] border-[#E5E0D5] hover:border-[#A8BBA4]"
                  }`}
                >

                  <span className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center font-bold ${
                    selected
                      ? "bg-[#54765A] text-white"
                      : "bg-[#EAE7DE] text-[#54765A]"
                  }`}>
                    {key}
                  </span>

                  <span className="text-[#344B3B] pt-1">
                    {value}
                  </span>

                </button>
              );
            }
          )}

        </div>


        {/* QUESTION NAVIGATION */}

        <div className="flex flex-wrap items-center justify-between gap-3 mt-9 pt-6 border-t border-[#E5E0D5]">

          <button
            onClick={() => setCurrentQuestion((previous) => previous - 1)}
            disabled={currentQuestion === 0}
            className="flex items-center gap-2 px-5 py-3 rounded-xl border border-[#E5E0D5] text-[#54765A] font-semibold disabled:opacity-40"
          >
            <ChevronLeft size={18} />
            Previous
          </button>

          {currentQuestion < questions.length - 1 ? (
            <button
              onClick={() => setCurrentQuestion((previous) => previous + 1)}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-[#54765A] text-white font-semibold hover:bg-[#45634B]"
            >
              Next Question
              <ChevronRight size={18} />
            </button>
          ) : (
            <button
              onClick={handleSubmitQuiz}
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#54765A] text-white font-semibold hover:bg-[#45634B] disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send size={18} />
                  Submit Quiz
                </>
              )}
            </button>
          )}

        </div>

      </div>


      {/* QUESTION NAVIGATOR */}

      <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-5">

        <h3 className="font-semibold text-[#344B3B] mb-4">
          Jump to Question
        </h3>

        <div className="flex flex-wrap gap-2">

          {questions.map((question, index) => {

            const answered = Boolean(
              answers[String(question.question_number)]
            );

            const active = currentQuestion === index;

            return (
              <button
                key={question.question_number}
                onClick={() => setCurrentQuestion(index)}
                className={`w-10 h-10 rounded-lg font-semibold text-sm transition ${
                  active
                    ? "bg-[#54765A] text-white"
                    : answered
                    ? "bg-[#E8F0E6] text-[#54765A] border border-[#B7CBB3]"
                    : "bg-[#F4F1E9] text-[#85877D] border border-[#E5E0D5]"
                }`}
              >
                {index + 1}
              </button>
            );
          })}

        </div>

        <p className="text-xs text-[#85877D] mt-4">
          Green indicates answered questions. Select any number to navigate.
        </p>

      </div>


      {/* SUBMIT ERROR */}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          {error}
        </div>
      )}


      {/* SUBMIT BUTTON */}

      <button
        onClick={handleSubmitQuiz}
        disabled={submitting}
        className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#344B3B] text-white font-semibold p-4 hover:bg-[#263A2D] disabled:opacity-50 transition"
      >
        {submitting ? (
          <>
            <Loader2 size={19} className="animate-spin" />
            Evaluating Your Answers...
          </>
        ) : (
          <>
            <Send size={19} />
            Submit Quiz
          </>
        )}
      </button>

    </div>
  );
}

export default PracticeQuiz;
