
import { useEffect, useRef, useState } from "react";

import {
  FileText,
  Upload,
  FileUp,
  MessageSquare,
  Brain,
  BookOpen,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Send,
  RefreshCw,
  Sparkles,
  X,
  Trash2,
  AlertTriangle,
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

import {
  uploadDocument,
  getDocuments,
  askDocumentQuestion,
  analyzeDocumentForExam,
  deleteDocument,
} from "../services/api";


// ============================================
// MARKDOWN RENDERER
// ============================================

function MarkdownRenderer({ content }) {
  return (
    <div
      className="
        text-[#48564A] text-sm leading-7 break-words
        [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-[#344B3B]
        [&_h1]:mt-7 [&_h1]:mb-4
        [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#344B3B]
        [&_h2]:mt-6 [&_h2]:mb-3
        [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-[#344B3B]
        [&_h3]:mt-5 [&_h3]:mb-2
        [&_p]:mb-4
        [&_strong]:font-bold [&_strong]:text-[#344B3B]
        [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4
        [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4
        [&_li]:mb-1
        [&_blockquote]:border-l-4
        [&_blockquote]:border-[#54765A]
        [&_blockquote]:pl-4
        [&_blockquote]:italic
        [&_blockquote]:text-[#71816E]
        [&_a]:text-[#54765A] [&_a]:underline
        [&_hr]:border-[#E5E0D5] [&_hr]:my-5
        [&_code]:bg-[#F0F0E8] [&_code]:text-[#54765A]
        [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded
        [&_pre]:bg-[#344B3B] [&_pre]:text-[#FFFCF5]
        [&_pre]:p-4 [&_pre]:rounded-xl [&_pre]:overflow-x-auto
        [&_pre_code]:bg-transparent [&_pre_code]:text-inherit
        [&_pre_code]:p-0
        [&_.katex-display]:overflow-x-auto
        [&_.katex-display]:py-3
      "
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-xl border border-[#E5E0D5] mb-5">
              <table className="w-full border-collapse">
                {children}
              </table>
            </div>
          ),

          th: ({ children }) => (
            <th className="bg-[#E9EFE5] text-[#344B3B] text-left font-bold p-3 border-b border-[#D6E1D1]">
              {children}
            </th>
          ),

          td: ({ children }) => (
            <td className="p-3 border-t border-[#E5E0D5] align-top">
              {children}
            </td>
          ),
        }}
      >
        {content || ""}
      </ReactMarkdown>
    </div>
  );
}


// ============================================
// MAIN DOCUMENTS COMPONENT
// ============================================

function Documents() {
  const fileInputRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [selectedDocument, setSelectedDocument] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [question, setQuestion] = useState("");

  const [answer, setAnswer] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  const [asking, setAsking] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const [deletingDocumentId, setDeletingDocumentId] = useState(null);
  const [documentToDelete, setDocumentToDelete] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const provider = "openai";


  // ============================================
  // LOAD DOCUMENTS
  // ============================================

  const loadDocuments = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getDocuments();
      const list = response.documents || [];

      setDocuments(list);

      setSelectedDocument((current) => {
        if (current) {
          return (
            list.find(
              (doc) => doc.document_id === current.document_id
            ) || null
          );
        }

        return list[0] || null;
      });

    } catch (err) {
      console.error("Document loading error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load documents. Please check your backend."
      );

    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    loadDocuments();
  }, []);


  // ============================================
  // UPLOAD PDF
  // ============================================

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");
    setSuccess("");
    setUploadProgress(0);

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please upload a PDF file.");
      event.target.value = "";
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setError("The PDF exceeds the maximum file size of 20 MB.");
      event.target.value = "";
      return;
    }

    try {
      setUploading(true);

      const response = await uploadDocument(
        file,
        setUploadProgress
      );

      if (response.status === "success") {
        setSuccess("PDF uploaded and processed successfully!");

        setAnswer(null);
        setAnalysis(null);
        setQuestion("");

        await loadDocuments();

        if (response.document) {
          setSelectedDocument(response.document);
        }
      }

    } catch (err) {
      console.error("Upload error:", err);

      setError(
        err.response?.data?.detail ||
        "PDF upload failed. Please try again."
      );

    } finally {
      setUploading(false);
      setUploadProgress(0);
      event.target.value = "";
    }
  };


  // ============================================
  // SELECT DOCUMENT
  // ============================================

  const handleSelectDocument = (document) => {
    setSelectedDocument(document);

    setAnswer(null);
    setAnalysis(null);
    setQuestion("");

    setError("");
    setSuccess("");
  };


  // ============================================
  // OPEN DELETE CONFIRMATION
  // ============================================

  const handleDeleteClick = (event, document) => {
    event.stopPropagation();

    setError("");
    setSuccess("");
    setDocumentToDelete(document);
  };


  // ============================================
  // CANCEL DOCUMENT DELETION
  // ============================================

  const handleCancelDelete = () => {
    if (deletingDocumentId) return;

    setDocumentToDelete(null);
  };


  // ============================================
  // DELETE DOCUMENT
  // ============================================

  const handleConfirmDelete = async () => {
    if (!documentToDelete || deletingDocumentId) return;

    const document = documentToDelete;
    const documentId = document.document_id;

    try {
      setDeletingDocumentId(documentId);
      setError("");
      setSuccess("");

      const response = await deleteDocument(documentId);

      if (response.status === "success") {
        const updatedDocuments = documents.filter(
          (item) => item.document_id !== documentId
        );

        setDocuments(updatedDocuments);

        // If the deleted document was selected,
        // select another available document.
        if (selectedDocument?.document_id === documentId) {
          setSelectedDocument(updatedDocuments[0] || null);

          setQuestion("");
          setAnswer(null);
          setAnalysis(null);
        }

        setDocumentToDelete(null);

        setSuccess(
          `"${document.filename}" was deleted successfully.`
        );
      }

    } catch (err) {
      console.error("Document deletion error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to delete this document. Please try again."
      );

    } finally {
      setDeletingDocumentId(null);
    }
  };


  // ============================================
  // ASK DOCUMENT QUESTION
  // ============================================

  const handleAskQuestion = async (event) => {
    event.preventDefault();

    if (!selectedDocument) {
      setError("Please select a document first.");
      return;
    }

    if (!question.trim()) return;

    try {
      setAsking(true);
      setError("");
      setAnswer(null);
      setAnalysis(null);

      const response = await askDocumentQuestion(
        selectedDocument.document_id,
        question,
        5
      );

      setAnswer(response);

    } catch (err) {
      console.error("Question error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to answer your question."
      );

    } finally {
      setAsking(false);
    }
  };


  // ============================================
  // EXAM ANALYSIS
  // ============================================

  const handleExamAnalysis = async () => {
    if (!selectedDocument) {
      setError("Please select a document first.");
      return;
    }

    try {
      setAnalyzing(true);
      setError("");
      setAnalysis(null);
      setAnswer(null);

      const response = await analyzeDocumentForExam(
        selectedDocument.document_id
      );

      setAnalysis(response);

    } catch (err) {
      console.error("Exam analysis error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to analyze this document."
      );

    } finally {
      setAnalyzing(false);
    }
  };


  // ============================================
  // USER INTERFACE
  // ============================================

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-12">

      {/* PAGE HEADER */}

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">

        <div>
          <div className="flex items-center gap-2 text-[#54765A] mb-2">
            <Sparkles size={17} />

            <span className="text-sm font-semibold">
              AI-Powered Learning
            </span>
          </div>

          <h1 className="text-3xl font-bold text-[#344B3B]">
            My Documents
          </h1>

          <p className="text-[#85877D] mt-2">
            Upload your study materials, ask questions and prepare for exams.
          </p>
        </div>

        <button
          onClick={loadDocuments}
          disabled={loading}
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[#DCD8CC] bg-[#FFFCF5] text-[#54765A] hover:bg-[#F0F3EA] transition disabled:opacity-50"
        >
          <RefreshCw size={17} />
          Refresh Library
        </button>

      </div>


      {/* ERROR MESSAGE */}

      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">

          <AlertCircle size={20} />

          <p className="text-sm flex-1">
            {error}
          </p>

          <button onClick={() => setError("")}>
            <X size={17} />
          </button>

        </div>
      )}


      {/* SUCCESS MESSAGE */}

      {success && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-green-50 border border-green-200 text-green-700">

          <CheckCircle2 size={20} />

          <p className="text-sm">
            {success}
          </p>

          <button
            onClick={() => setSuccess("")}
            className="ml-auto"
          >
            <X size={17} />
          </button>

        </div>
      )}


      {/* UPLOAD SECTION */}

      <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6 md:p-8">

        <div className="flex items-center gap-3 mb-5">

          <div className="p-3 rounded-xl bg-[#E9EFE5] text-[#54765A]">
            <FileUp size={23} />
          </div>

          <div>
            <h2 className="text-lg font-bold text-[#344B3B]">
              Upload Study Material
            </h2>

            <p className="text-sm text-[#85877D]">
              Add PDF notes, textbooks, assignments or project reports.
            </p>
          </div>

        </div>

        <div
          onClick={() => {
            if (!uploading) {
              fileInputRef.current?.click();
            }
          }}
          className={`border-2 border-dashed border-[#C9D5C4] rounded-2xl p-8 text-center transition ${
            uploading
              ? "opacity-60 cursor-not-allowed"
              : "cursor-pointer hover:bg-[#F5F7F0]"
          }`}
        >

          <div className="w-14 h-14 rounded-full bg-[#E9EFE5] flex items-center justify-center mx-auto mb-4 text-[#54765A]">

            {uploading ? (
              <LoaderCircle size={27} className="animate-spin" />
            ) : (
              <Upload size={27} />
            )}

          </div>

          <h3 className="font-semibold text-[#344B3B]">
            {uploading
              ? "Processing your PDF..."
              : "Click to upload a PDF"}
          </h3>

          <p className="text-sm text-[#85877D] mt-2">
            PDF files only · Maximum 20 MB
          </p>

          {uploading && (
            <div className="max-w-md mx-auto mt-5">

              <div className="h-2 bg-[#E5E0D5] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#54765A] rounded-full transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>

              <p className="text-sm text-[#54765A] mt-2">
                {uploadProgress}% uploaded
              </p>

            </div>
          )}

        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={handleUpload}
          disabled={uploading}
        />

      </div>


      {/* DOCUMENT LIBRARY */}

      <div>

        <div className="flex items-center justify-between mb-5">

          <div>
            <h2 className="text-xl font-bold text-[#344B3B]">
              Your Library
            </h2>

            <p className="text-sm text-[#85877D] mt-1">
              {documents.length} document
              {documents.length !== 1 ? "s" : ""} uploaded
            </p>
          </div>

        </div>


        {loading ? (

          <div className="bg-[#FFFCF5] rounded-2xl border border-[#E5E0D5] p-10 text-center">

            <LoaderCircle
              className="animate-spin mx-auto text-[#54765A]"
              size={30}
            />

            <p className="text-[#85877D] mt-3">
              Loading your documents...
            </p>

          </div>

        ) : documents.length === 0 ? (

          <div className="bg-[#FFFCF5] rounded-2xl border border-[#E5E0D5] p-10 text-center">

            <FileText
              size={38}
              className="mx-auto text-[#A6AE9F]"
            />

            <h3 className="font-semibold text-[#344B3B] mt-4">
              Your library is empty
            </h3>

            <p className="text-sm text-[#85877D] mt-2">
              Upload your first PDF to start learning with AI.
            </p>

          </div>

        ) : (

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">

            {documents.map((document) => {

              const isSelected =
                selectedDocument?.document_id === document.document_id;

              const isDeleting =
                deletingDocumentId === document.document_id;

              return (
                <div
                  key={document.document_id}
                  className={`relative text-left bg-[#FFFCF5] border rounded-2xl p-5 transition hover:shadow-sm ${
                    isSelected
                      ? "border-[#54765A] ring-2 ring-[#54765A]/10"
                      : "border-[#E5E0D5]"
                  }`}
                >

                  {/* DOCUMENT SELECT AREA */}

                  <button
                    type="button"
                    onClick={() => handleSelectDocument(document)}
                    disabled={Boolean(deletingDocumentId)}
                    className="w-full text-left disabled:opacity-60"
                  >

                    <div className="flex items-start justify-between gap-3">

                      <div className="p-3 rounded-xl bg-[#E9EFE5] text-[#54765A]">
                        <FileText size={22} />
                      </div>

                      {isSelected && (
                        <CheckCircle2
                          size={19}
                          className="text-[#54765A]"
                        />
                      )}

                    </div>

                    <h3 className="font-semibold text-[#344B3B] mt-4 break-words pr-2">
                      {document.filename}
                    </h3>

                    <div className="flex flex-wrap gap-3 mt-3 text-xs text-[#85877D]">

                      <span>
                        {document.pages_processed || document.pages?.length || 0} pages
                      </span>

                      <span>
                        {document.chunks_count || 0} chunks
                      </span>

                    </div>

                    <p className="text-[11px] text-[#A0A094] mt-3 break-all">
                      ID: {document.document_id}
                    </p>

                  </button>


                  {/* DELETE BUTTON */}

                  <div className="flex justify-end mt-4 pt-3 border-t border-[#E5E0D5]">

                    <button
                      type="button"
                      onClick={(event) => handleDeleteClick(event, document)}
                      disabled={Boolean(deletingDocumentId)}
                      title="Delete document"
                      aria-label={`Delete ${document.filename}`}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#B45345] hover:bg-red-50 border border-transparent hover:border-red-200 transition disabled:opacity-50"
                    >

                      {isDeleting ? (
                        <LoaderCircle
                          size={15}
                          className="animate-spin"
                        />
                      ) : (
                        <Trash2 size={15} />
                      )}

                      {isDeleting ? "Deleting..." : "Delete"}

                    </button>

                  </div>

                </div>
              );
            })}

          </div>
        )}

      </div>


      {/* AI TOOLS */}

      {selectedDocument && (

        <div className="space-y-6">

          {/* SELECTED DOCUMENT */}

          <div className="bg-[#E9EFE5] border border-[#D6E1D1] rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">

            <div className="flex items-center gap-3 min-w-0">

              <div className="p-3 bg-[#FFFCF5] rounded-xl text-[#54765A]">
                <BookOpen size={22} />
              </div>

              <div className="min-w-0">

                <p className="text-xs text-[#71816E] font-semibold">
                  SELECTED DOCUMENT
                </p>

                <h3 className="font-bold text-[#344B3B] break-words">
                  {selectedDocument.filename}
                </h3>

              </div>

            </div>

            <button
              onClick={handleExamAnalysis}
              disabled={analyzing || asking || Boolean(deletingDocumentId)}
              className="flex items-center justify-center gap-2 bg-[#54765A] hover:bg-[#405E46] text-white px-5 py-3 rounded-xl font-semibold transition disabled:opacity-50"
            >

              {analyzing ? (
                <LoaderCircle
                  className="animate-spin"
                  size={18}
                />
              ) : (
                <Brain size={18} />
              )}

              {analyzing
                ? "Analyzing..."
                : "Analyze for Exams"}

            </button>

          </div>


          {/* DOCUMENT QUESTION ANSWERING */}

          <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6">

            <div className="flex items-center gap-3 mb-5">

              <div className="p-3 rounded-xl bg-[#E9EFE5] text-[#54765A]">
                <MessageSquare size={22} />
              </div>

              <div>
                <h2 className="font-bold text-[#344B3B] text-lg">
                  Ask Your Document
                </h2>

                <p className="text-sm text-[#85877D]">
                  Ask questions and get answers grounded in your PDF.
                </p>
              </div>

            </div>

            <form
              onSubmit={handleAskQuestion}
              className="space-y-3"
            >

              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Example: Explain the main concepts covered in this document..."
                rows={3}
                className="w-full bg-[#F8F6EF] border border-[#E5E0D5] rounded-xl p-4 text-[#344B3B] placeholder:text-[#A6A69A] outline-none focus:border-[#54765A] resize-y"
              />

              <div className="flex justify-end">

                <button
                  type="submit"
                  disabled={
                    asking ||
                    analyzing ||
                    Boolean(deletingDocumentId) ||
                    !question.trim()
                  }
                  className="flex items-center gap-2 bg-[#54765A] hover:bg-[#405E46] text-white px-5 py-3 rounded-xl font-semibold transition disabled:opacity-50"
                >

                  {asking ? (
                    <LoaderCircle
                      className="animate-spin"
                      size={18}
                    />
                  ) : (
                    <Send size={18} />
                  )}

                  {asking ? "Thinking..." : "Ask AI"}

                </button>

              </div>

            </form>

          </div>


          {/* AI ANSWER */}

          {answer && (

            <div className="bg-[#FFFCF5] border border-[#D6E1D1] rounded-2xl p-6">

              <div className="flex items-center gap-3 mb-5">

                <Sparkles
                  className="text-[#54765A]"
                  size={22}
                />

                <h2 className="text-lg font-bold text-[#344B3B]">
                  AI Answer
                </h2>

              </div>

              <MarkdownRenderer content={answer.answer} />

              {answer.sources?.length > 0 && (

                <div className="mt-6 pt-5 border-t border-[#E5E0D5]">

                  <h3 className="font-semibold text-[#344B3B] mb-3">
                    Sources from your document
                  </h3>

                  <div className="flex flex-wrap gap-2">

                    {answer.sources.map((source, index) => (

                      <span
                        key={`${source.page}-${source.chunk_id}-${index}`}
                        className="text-xs bg-[#E9EFE5] text-[#54765A] px-3 py-2 rounded-lg"
                      >
                        Page {source.page} · Chunk {source.chunk_id}
                      </span>

                    ))}

                  </div>

                </div>

              )}

            </div>

          )}


          {/* EXAM ANALYSIS */}

          {analysis && (

            <div className="bg-[#FFFCF5] border border-[#D6E1D1] rounded-2xl p-6">

              <div className="flex items-center gap-3 mb-5">

                <div className="p-3 rounded-xl bg-[#E9EFE5] text-[#54765A]">
                  <Brain size={23} />
                </div>

                <div>

                  <h2 className="text-lg font-bold text-[#344B3B]">
                    Exam Preparation Analysis
                  </h2>

                  <p className="text-sm text-[#85877D]">
                    AI-generated topics and preparation priorities
                  </p>

                </div>

              </div>

              <MarkdownRenderer content={analysis.analysis} />

              <div className="mt-6 pt-5 border-t border-[#E5E0D5] flex flex-wrap gap-3 text-xs text-[#85877D]">

                <span>
                  {analysis.chunks_analyzed} chunks analyzed
                </span>

                <span>
                  {analysis.source_pages?.length || 0} source pages
                </span>

                <span>
                  Provider: {analysis.provider}
                </span>

              </div>

              {analysis.context_was_limited && (
                <p className="mt-3 text-xs text-[#A16A32]">
                  Note: The document context was limited during analysis.
                  Some content may not have been included.
                </p>
              )}

            </div>

          )}

        </div>

      )}


      {/* ========================================
          DELETE CONFIRMATION DIALOG
      ======================================== */}

      {documentToDelete && (

        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#253329]/50 backdrop-blur-sm p-4"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !deletingDocumentId
            ) {
              handleCancelDelete();
            }
          }}
        >

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="w-full max-w-md bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl shadow-2xl p-6"
          >

            <div className="flex items-start gap-4">

              <div className="p-3 rounded-xl bg-red-50 text-red-600">
                <AlertTriangle size={25} />
              </div>

              <div className="flex-1">

                <h2
                  id="delete-dialog-title"
                  className="text-lg font-bold text-[#344B3B]"
                >
                  Delete this document?
                </h2>

                <p className="text-sm text-[#85877D] mt-2 leading-6">
                  Are you sure you want to delete
                  {" "}
                  <span className="font-semibold text-[#344B3B] break-words">
                    {documentToDelete.filename}
                  </span>
                  ?
                </p>

              </div>

            </div>


            <div className="mt-5 p-4 rounded-xl bg-[#F5F3EA] border border-[#E5E0D5]">

              <p className="text-sm text-[#6F756A] leading-6">
                This will permanently remove the PDF and its AI-searchable
                content from your library.
              </p>

              <p className="text-sm text-[#54765A] font-medium mt-2">
                Your completed quiz history will be preserved.
              </p>

            </div>


            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 mt-6">

              <button
                type="button"
                onClick={handleCancelDelete}
                disabled={Boolean(deletingDocumentId)}
                className="px-5 py-3 rounded-xl border border-[#DCD8CC] text-[#54765A] font-semibold hover:bg-[#F0F3EA] transition disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(deletingDocumentId)}
                className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#B45345] hover:bg-[#963D32] text-white font-semibold transition disabled:opacity-60"
              >

                {deletingDocumentId ? (
                  <>
                    <LoaderCircle size={17} className="animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={17} />
                    Delete Document
                  </>
                )}

              </button>

            </div>

          </div>

        </div>

      )}

    </div>
  );
}

export default Documents;
