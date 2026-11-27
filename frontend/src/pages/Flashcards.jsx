
import { useEffect, useMemo, useState } from "react";

import {
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  RefreshCw,
  Layers,
  Loader2,
  AlertCircle,
  FileText,
  Save,
  Trash2,
  FolderOpen,
  Clock,
  ArrowLeft,
  TrendingUp,
} from "lucide-react";

import {
  getDocuments,
  generateDocumentFlashcards,
  createFlashcardDeck,
  getFlashcardDecks,
  recordFlashcardReview,
  deleteFlashcardDeck,
  getFlashcardStatistics,
} from "../services/api";

const STORAGE_KEY = "student-ai-flashcard-decks";


function readSavedDecks() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );

    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}


function createId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}


function Flashcards() {
  const [documents, setDocuments] = useState([]);
  const [selectedDocument, setSelectedDocument] = useState("");

  const [numCards, setNumCards] = useState(10);
  const [difficulty, setDifficulty] = useState("mixed");

  const [savedDecks, setSavedDecks] = useState(readSavedDecks);
  const [activeDeckId, setActiveDeckId] = useState(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [loadingDecks, setLoadingDecks] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [savingReview, setSavingReview] = useState(false);

  const [flashcardStats, setFlashcardStats] = useState(null);

  const [error, setError] = useState("");
  const [revisionMode, setRevisionMode] = useState(false);


  // ============================================
  // SAVE DECKS TO LOCAL STORAGE
  // BACKUP AND MIGRATION SUPPORT
  // ============================================

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(savedDecks)
    );
  }, [savedDecks]);


  // ============================================
  // LOAD PERSISTENT DECKS
  // MIGRATE EXISTING LOCAL DECKS
  // ============================================

  useEffect(() => {
    let cancelled = false;

    const loadPersistentDecks = async () => {
      try {
        setLoadingDecks(true);

        const localDecks = readSavedDecks();

        // Get decks already stored in PostgreSQL.
        const initialResponse = await getFlashcardDecks();

        let serverDecks = initialResponse.decks || [];

        const serverIds = new Set(
          serverDecks.map((deck) => deck.id)
        );

        // Migrate old browser decks that are not on the server.
        const failedMigrations = [];

        for (const deck of localDecks) {
          if (serverIds.has(deck.id)) continue;

          try {
            await createFlashcardDeck(deck);
          } catch (migrationError) {
            failedMigrations.push(deck);

            console.warn(
              "Flashcard migration failed:",
              deck.name,
              migrationError.response?.data?.detail ||
                migrationError.message
            );
          }
        }

        // Retrieve the final server collection.
        const finalResponse = await getFlashcardDecks();

        serverDecks = finalResponse.decks || [];

        if (cancelled) return;

        const finalServerIds = new Set(
          serverDecks.map((deck) => deck.id)
        );

        // Keep local-only decks visible if migration failed.
        const remainingLocalDecks = failedMigrations
          .filter((deck) => !finalServerIds.has(deck.id))
          .map((deck) => ({
            ...deck,
            isLocalOnly: true,
          }));

        setSavedDecks([
          ...serverDecks,
          ...remainingLocalDecks,
        ]);

        // Load persistent analytics.
        const statsResponse = await getFlashcardStatistics();

        if (!cancelled) {
          setFlashcardStats(statsResponse.statistics);
        }

      } catch (err) {
        console.error(
          "Unable to load persistent flashcards:",
          err
        );

        if (!cancelled) {
          setError(
            err.response?.data?.detail ||
            "Unable to synchronize flashcard decks. Browser-saved decks are preserved."
          );
        }

      } finally {
        if (!cancelled) {
          setLoadingDecks(false);
        }
      }
    };

    loadPersistentDecks();

    return () => {
      cancelled = true;
    };
  }, []);


  // ============================================
  // LOAD UPLOADED DOCUMENTS
  // ============================================

  useEffect(() => {
    const loadDocuments = async () => {
      try {
        const response = await getDocuments();

        const items = response.documents || [];

        setDocuments(items);

        if (items.length > 0) {
          setSelectedDocument(items[0].document_id);
        }

      } catch (err) {
        setError(
          err.response?.data?.detail ||
          "Unable to load uploaded documents."
        );

      } finally {
        setLoadingDocuments(false);
      }
    };

    loadDocuments();
  }, []);


  // ============================================
  // REFRESH PERSISTENT ANALYTICS
  // ============================================

  const refreshFlashcardStats = async () => {
    try {
      const response = await getFlashcardStatistics();

      setFlashcardStats(response.statistics);

    } catch (err) {
      console.error(
        "Unable to refresh flashcard analytics:",
        err
      );
    }
  };


  // ============================================
  // ACTIVE DECK
  // ============================================

  const activeDeck = useMemo(
    () =>
      savedDecks.find(
        (deck) => deck.id === activeDeckId
      ) || null,
    [savedDecks, activeDeckId]
  );

  const flashcards = activeDeck?.cards || [];


  // ============================================
  // REVISION FILTER
  // ============================================

  const visibleCards = useMemo(() => {
    if (!revisionMode) {
      return flashcards;
    }

    return flashcards.filter(
      (card) => card.status !== "learned"
    );
  }, [flashcards, revisionMode]);

  const currentCard = visibleCards[currentIndex];

  const learnedCount = flashcards.filter(
    (card) => card.status === "learned"
  ).length;

  const revisionCount = flashcards.length - learnedCount;


  // ============================================
  // GENERATE AND SAVE FLASHCARDS
  // ============================================

  const generateCards = async () => {
    if (!selectedDocument) {
      setError("Please select a document first.");
      return;
    }

    try {
      setGenerating(true);
      setError("");
      setRevisionMode(false);
      setCurrentIndex(0);
      setIsFlipped(false);

      const response = await generateDocumentFlashcards(
        selectedDocument,
        numCards,
        difficulty
      );

      const generated = response.flashcards || [];

      if (!generated.length) {
        throw new Error(
          "The AI did not generate any flashcards."
        );
      }

      const selectedFile = documents.find(
        (document) =>
          document.document_id === selectedDocument
      );

      const deckId = createId();

      const preparedCards = generated.map((card) => ({
        ...card,
        id: createId(),
        status: "revision",
      }));

      const newDeck = {
        id: deckId,
        name: selectedFile?.filename || "Study Flashcards",
        documentId: selectedDocument,
        provider: "openai",
        difficulty,
        createdAt: new Date().toISOString(),
        cards: preparedCards,
      };

      // Save to PostgreSQL before updating the UI.
      const saveResponse = await createFlashcardDeck(newDeck);

      const savedDeck = saveResponse.deck;

      setSavedDecks((previous) => [
        savedDeck,
        ...previous.filter(
          (deck) => deck.id !== savedDeck.id
        ),
      ]);

      setActiveDeckId(savedDeck.id);

      await refreshFlashcardStats();

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.message ||
        "Flashcard generation failed."
      );

    } finally {
      setGenerating(false);
    }
  };


  // ============================================
  // OPEN SAVED DECK
  // ============================================

  const openDeck = (deckId) => {
    setActiveDeckId(deckId);
    setCurrentIndex(0);
    setIsFlipped(false);
    setRevisionMode(false);
    setError("");
  };


  // ============================================
  // DELETE SAVED DECK
  // ============================================

  const deleteDeck = async (deckId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this flashcard deck?"
    );

    if (!confirmed) return;

    const deckToDelete = savedDecks.find(
      (deck) => deck.id === deckId
    );

    try {
      setError("");

      // Local-only decks may not have reached PostgreSQL.
      if (!deckToDelete?.isLocalOnly) {
        await deleteFlashcardDeck(deckId);
      }

      setSavedDecks((previous) =>
        previous.filter(
          (deck) => deck.id !== deckId
        )
      );

      if (activeDeckId === deckId) {
        setActiveDeckId(null);
        setCurrentIndex(0);
        setIsFlipped(false);
        setRevisionMode(false);
      }

      await refreshFlashcardStats();

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to delete flashcard deck."
      );
    }
  };


  // ============================================
  // NAVIGATION
  // ============================================

  const changeCard = (direction) => {
    if (!visibleCards.length) return;

    setCurrentIndex((previous) => {
      if (direction === "next") {
        return (previous + 1) % visibleCards.length;
      }

      return (
        previous - 1 + visibleCards.length
      ) % visibleCards.length;
    });

    setIsFlipped(false);
  };


  // ============================================
  // UPDATE LEARNING STATUS
  // PERSIST REVIEW HISTORY
  // ============================================

  const markCard = async (status) => {
    if (!activeDeck || !currentCard || savingReview) {
      return;
    }

    const cardId = currentCard.id;

    try {
      setSavingReview(true);
      setError("");

      // Save review and card status in PostgreSQL.
      await recordFlashcardReview(
        activeDeckId,
        cardId,
        status
      );

      // Update UI after successful database saving.
      setSavedDecks((previous) =>
        previous.map((deck) => {
          if (deck.id !== activeDeckId) {
            return deck;
          }

          return {
            ...deck,
            cards: deck.cards.map((card) =>
              card.id === cardId
                ? { ...card, status }
                : card
            ),
          };
        })
      );

      setIsFlipped(false);

      if (currentIndex >= visibleCards.length - 1) {
        setCurrentIndex(0);
      }

      await refreshFlashcardStats();

    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to save your flashcard review."
      );

    } finally {
      setSavingReview(false);
    }
  };


  // ============================================
  // REVISION MODE
  // ============================================

  const startRevision = () => {
    setRevisionMode(true);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const exitRevision = () => {
    setRevisionMode(false);
    setCurrentIndex(0);
    setIsFlipped(false);
  };


  // ============================================
  // DATE FORMAT
  // ============================================

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };


  // ============================================
  // ANALYTICS VALUES
  // ============================================

  const totalCards = flashcardStats?.total_cards ?? 0;
  const totalLearned = flashcardStats?.learned_cards ?? 0;
  const totalRevision = flashcardStats?.revision_cards ?? 0;
  const reviewedCards = flashcardStats?.unique_cards_reviewed ?? 0;
  const reviewEvents = flashcardStats?.review_events ?? 0;
  const masteryPercentage = flashcardStats?.mastery_percentage ?? 0;

  const weeklyActivity = flashcardStats?.weekly_activity || [];

  const maxWeeklyReviews = Math.max(
    1,
    ...weeklyActivity.map((day) => day.reviews)
  );


  // ============================================
  // MAIN UI
  // ============================================

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-10">

      {/* HEADER */}

      <div>
        <div className="flex items-center gap-3 mb-3">

          <div className="w-12 h-12 rounded-2xl bg-[#E3EBDD] flex items-center justify-center">
            <Brain size={25} className="text-[#526B55]" />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-[#344B3B]">
              AI Flashcards
            </h1>

            <p className="text-[#85877D] mt-1">
              Turn your study materials into active recall practice.
            </p>
          </div>

        </div>
      </div>


      {/* PERSISTENT STATISTICS */}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        <StatCard
          icon={<Layers size={20} />}
          label="Total Cards"
          value={totalCards}
        />

        <StatCard
          icon={<Check size={20} />}
          label="Learned"
          value={totalLearned}
        />

        <StatCard
          icon={<RefreshCw size={20} />}
          label="Needs Revision"
          value={totalRevision}
        />

        <StatCard
          icon={<TrendingUp size={20} />}
          label="Cards Reviewed"
          value={reviewedCards}
        />

      </div>


      {/* ANALYTICS PANEL */}

      <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6 shadow-sm">

        <div className="flex items-center justify-between gap-3 mb-5">

          <div>
            <h2 className="text-lg font-bold text-[#344B3B]">
              Learning Analytics
            </h2>

            <p className="text-sm text-[#85877D] mt-1">
              Your persistent flashcard learning progress
            </p>
          </div>

          <TrendingUp size={23} className="text-[#829078]" />

        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-7">

          <div className="p-4 rounded-xl bg-[#EAF0E6]">
            <p className="text-sm text-[#526B55]">
              Mastery Percentage
            </p>

            <p className="text-3xl font-bold text-[#344B3B] mt-2">
              {masteryPercentage}%
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F5EBDD]">
            <p className="text-sm text-[#8B6842]">
              Total Review Actions
            </p>

            <p className="text-3xl font-bold text-[#715638] mt-2">
              {reviewEvents}
            </p>
          </div>

        </div>

        <div>

          <h3 className="font-semibold text-[#344B3B] mb-4">
            Last 7 Days Activity
          </h3>

          {weeklyActivity.length === 0 ? (

            <p className="text-sm text-[#85877D]">
              Your weekly review activity will appear here.
            </p>

          ) : (

            <div className="space-y-3">

              {weeklyActivity.map((day) => (

                <div
                  key={day.date}
                  className="flex items-center gap-3"
                >

                  <span className="w-24 text-xs text-[#85877D] shrink-0">
                    {new Date(`${day.date}T00:00:00`).toLocaleDateString(
                      "en-IN",
                      {
                        weekday: "short",
                        day: "numeric",
                      }
                    )}
                  </span>

                  <div className="flex-1 h-3 bg-[#E5E0D5] rounded-full overflow-hidden">

                    <div
                      className="h-full bg-[#829A78] rounded-full transition-all"
                      style={{
                        width: `${
                          (day.reviews / maxWeeklyReviews) * 100
                        }%`,
                      }}
                    />

                  </div>

                  <span className="w-8 text-right text-xs font-semibold text-[#526B55]">
                    {day.reviews}
                  </span>

                </div>

              ))}

            </div>

          )}

        </div>

      </div>


      {/* ERROR MESSAGE */}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex gap-2 items-start">
          <AlertCircle size={19} className="shrink-0 mt-0.5" />
          <p className="text-sm">{error}</p>
        </div>
      )}


      {/* GENERATION PANEL */}

      <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6 shadow-sm">

        <div className="flex items-center gap-2 mb-5">
          <Sparkles className="text-[#788F70]" size={21} />

          <h2 className="text-lg font-bold text-[#344B3B]">
            Create Flashcards
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

          {/* STUDY MATERIAL */}

          <div>
            <label className="block text-sm font-semibold text-[#526B55] mb-2">
              Select Study Material
            </label>

            <select
              value={selectedDocument}
              onChange={(event) =>
                setSelectedDocument(event.target.value)
              }
              disabled={loadingDocuments || generating}
              className="w-full p-3 rounded-xl border border-[#DDD8CA] bg-white text-[#344B3B] outline-none focus:ring-2 focus:ring-[#9BAE94]"
            >
              {loadingDocuments ? (
                <option>Loading documents...</option>
              ) : documents.length === 0 ? (
                <option value="">No documents uploaded</option>
              ) : (
                documents.map((document) => (
                  <option
                    key={document.document_id}
                    value={document.document_id}
                  >
                    {document.filename}
                  </option>
                ))
              )}
            </select>
          </div>


          {/* NUMBER OF FLASHCARDS */}

          <div>
            <label className="block text-sm font-semibold text-[#526B55] mb-2">
              Number of Flashcards
            </label>

            <select
              value={numCards}
              onChange={(event) =>
                setNumCards(Number(event.target.value))
              }
              disabled={generating}
              className="w-full p-3 rounded-xl border border-[#DDD8CA] bg-white text-[#344B3B] outline-none focus:ring-2 focus:ring-[#9BAE94]"
            >
              {[5, 10, 15, 20, 30, 40].map((number) => (
                <option key={number} value={number}>
                  {number} Cards
                </option>
              ))}
            </select>
          </div>


          {/* DIFFICULTY */}

          <div>
            <label className="block text-sm font-semibold text-[#526B55] mb-2">
              Difficulty
            </label>

            <select
              value={difficulty}
              onChange={(event) =>
                setDifficulty(event.target.value)
              }
              disabled={generating}
              className="w-full p-3 rounded-xl border border-[#DDD8CA] bg-white text-[#344B3B] outline-none focus:ring-2 focus:ring-[#9BAE94]"
            >
              <option value="mixed">Mixed</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

        </div>


        {/* GENERATE BUTTON */}

        <button
          onClick={generateCards}
          disabled={
            generating ||
            loadingDocuments ||
            loadingDecks ||
            !documents.length
          }
          className="mt-6 w-full md:w-auto px-7 py-3 rounded-xl bg-[#526B55] text-white font-semibold flex items-center justify-center gap-2 hover:bg-[#405743] transition disabled:opacity-50"
        >
          {generating ? (
            <>
              <Loader2 size={19} className="animate-spin" />
              Generating Flashcards...
            </>
          ) : (
            <>
              <Sparkles size={19} />
              Generate & Save Deck
            </>
          )}
        </button>

        {!loadingDocuments && documents.length === 0 && (
          <p className="text-sm text-[#85877D] mt-3">
            Upload a PDF in My Documents before generating flashcards.
          </p>
        )}

      </div>


      {/* SAVED DECKS */}

      <div className="space-y-4">

        <div className="flex items-center justify-between gap-3">

          <div className="flex items-center gap-2">
            <FolderOpen size={21} className="text-[#788F70]" />

            <h2 className="text-xl font-bold text-[#344B3B]">
              My Saved Decks
            </h2>
          </div>

          <span className="text-sm text-[#85877D]">
            {savedDecks.length}{" "}
            {savedDecks.length === 1 ? "deck" : "decks"}
          </span>

        </div>


        {loadingDecks ? (

          <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-8 text-center">

            <Loader2
              size={27}
              className="mx-auto text-[#829078] animate-spin mb-3"
            />

            <p className="text-sm text-[#85877D]">
              Loading your saved flashcard decks...
            </p>

          </div>

        ) : savedDecks.length === 0 ? (

          <div className="bg-[#FFFCF5] border border-dashed border-[#CFCDBF] rounded-2xl p-8 text-center">

            <Save size={30} className="mx-auto text-[#829078] mb-3" />

            <h3 className="font-bold text-[#344B3B]">
              No saved decks yet
            </h3>

            <p className="text-sm text-[#85877D] mt-2">
              Generate your first flashcard deck. It will automatically appear here.
            </p>

          </div>

        ) : (

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {savedDecks.map((deck) => {

              const completed = deck.cards.filter(
                (card) => card.status === "learned"
              ).length;

              const isActive = deck.id === activeDeckId;

              return (
                <div
                  key={deck.id}
                  className={`bg-[#FFFCF5] border rounded-2xl p-5 transition ${
                    isActive
                      ? "border-[#829A78] ring-1 ring-[#829A78]"
                      : "border-[#E5E0D5]"
                  }`}
                >

                  <div className="flex items-start justify-between gap-3">

                    <div className="flex items-start gap-3 min-w-0">

                      <div className="w-11 h-11 shrink-0 rounded-xl bg-[#E8EDE3] flex items-center justify-center">
                        <BookOpen size={21} className="text-[#526B55]" />
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-bold text-[#344B3B] truncate">
                          {deck.name}
                        </h3>

                        <p className="text-xs text-[#85877D] mt-1">
                          {deck.cards.length} cards · {deck.difficulty}
                        </p>
                      </div>

                    </div>

                    <button
                      onClick={() => deleteDeck(deck.id)}
                      title="Delete deck"
                      className="p-2 rounded-lg text-[#A47769] hover:bg-[#F7E9E5] shrink-0"
                    >
                      <Trash2 size={17} />
                    </button>

                  </div>

                  <div className="flex items-center gap-2 mt-4 text-xs text-[#85877D]">
                    <Clock size={14} />
                    {formatDate(deck.createdAt)}
                  </div>

                  <div className="mt-4">

                    <div className="flex justify-between text-xs mb-2">
                      <span className="text-[#77796F]">
                        Learning progress
                      </span>

                      <span className="font-semibold text-[#526B55]">
                        {completed}/{deck.cards.length}
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[#E5E0D5] overflow-hidden">
                      <div
                        className="h-full bg-[#829A78] transition-all"
                        style={{
                          width: `${
                            deck.cards.length
                              ? (completed / deck.cards.length) * 100
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                  </div>

                  <button
                    onClick={() => openDeck(deck.id)}
                    className="mt-5 w-full py-2.5 rounded-xl bg-[#E8EFE5] text-[#405E46] font-semibold text-sm hover:bg-[#DCE8D7] transition"
                  >
                    {isActive ? "Continue Learning" : "Open Deck"}
                  </button>

                </div>
              );
            })}

          </div>
        )}

      </div>


      {/* ACTIVE FLASHCARD AREA */}

      {activeDeck && (

        <div className="space-y-5">

          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">

            <div>

              <button
                onClick={() => {
                  setActiveDeckId(null);
                  setRevisionMode(false);
                }}
                className="flex items-center gap-2 text-sm text-[#788F70] hover:text-[#344B3B] mb-3"
              >
                <ArrowLeft size={16} />
                Back to saved decks
              </button>

              <h2 className="text-xl font-bold text-[#344B3B]">
                {revisionMode ? "Revision Mode" : activeDeck.name}
              </h2>

              <p className="text-sm text-[#85877D] mt-1">
                {revisionMode
                  ? "Practice the cards you haven't mastered yet."
                  : "Think of the answer before revealing the card."}
              </p>

            </div>

            <button
              onClick={
                revisionMode ? exitRevision : startRevision
              }
              disabled={!revisionMode && revisionCount === 0}
              className="px-4 py-2 rounded-xl border border-[#B9C7B2] text-[#526B55] font-semibold hover:bg-[#EAF0E6] disabled:opacity-40"
            >
              {revisionMode ? "Show All Cards" : "Start Revision"}
            </button>

          </div>


          {/* PROGRESS BAR */}

          {visibleCards.length > 0 && (

            <div className="w-full h-2 rounded-full bg-[#E5E0D5] overflow-hidden">
              <div
                className="h-full bg-[#829A78] transition-all"
                style={{
                  width: `${
                    ((currentIndex + 1) / visibleCards.length) * 100
                  }%`,
                }}
              />
            </div>

          )}


          {currentCard ? (

            <>

              {/* FLASHCARD */}

              <button
                type="button"
                onClick={() =>
                  setIsFlipped((previous) => !previous)
                }
                className="w-full min-h-[320px] md:min-h-[360px] bg-[#FFFCF5] border border-[#DCDCCF] rounded-3xl p-8 md:p-12 shadow-sm flex flex-col items-center justify-center text-center hover:border-[#9BAE94] transition"
              >

                <div className="flex items-center justify-between w-full mb-8">

                  <span className="text-xs font-bold tracking-widest text-[#829078] uppercase">
                    Card {currentIndex + 1} / {visibleCards.length}
                  </span>

                  <span className="px-3 py-1 rounded-full bg-[#E8EDE3] text-[#526B55] text-xs font-semibold capitalize">
                    {currentCard.difficulty || "Mixed"}
                  </span>

                </div>

                <div className="flex items-center gap-2 text-[#829078] mb-6">

                  {isFlipped ? (
                    <Check size={19} />
                  ) : (
                    <BookOpen size={19} />
                  )}

                  <span className="text-sm font-semibold uppercase tracking-wider">
                    {isFlipped ? "Answer" : "Question"}
                  </span>

                </div>

                <p className="text-xl md:text-2xl font-semibold text-[#344B3B] leading-relaxed max-w-3xl">
                  {isFlipped
                    ? currentCard.back
                    : currentCard.front}
                </p>

                <div className="mt-9 flex items-center gap-2 text-[#829078] text-sm">
                  <RotateCcw size={16} />
                  Click to {isFlipped ? "see question" : "reveal answer"}
                </div>

              </button>


              {/* SOURCE */}

              {currentCard.source_pages?.length > 0 && (
                <p className="text-xs text-[#85877D] text-center">
                  Source pages: {currentCard.source_pages.join(", ")}
                </p>
              )}


              {/* NAVIGATION */}

              <div className="flex items-center justify-between gap-3">

                <button
                  onClick={() => changeCard("previous")}
                  disabled={savingReview}
                  className="flex items-center gap-2 px-4 py-3 rounded-xl border border-[#DCDCCF] text-[#526B55] hover:bg-[#EAF0E6] disabled:opacity-50"
                >
                  <ChevronLeft size={19} />
                  Previous
                </button>

                <span className="text-sm font-semibold text-[#85877D]">
                  {currentIndex + 1} of {visibleCards.length}
                </span>

                <button
                  onClick={() => changeCard("next")}
                  disabled={savingReview}
                  className="flex items-center gap-2 px-4 py-3 rounded-xl border border-[#DCDCCF] text-[#526B55] hover:bg-[#EAF0E6] disabled:opacity-50"
                >
                  Next
                  <ChevronRight size={19} />
                </button>

              </div>


              {/* LEARNING ACTIONS */}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <button
                  onClick={() => markCard("revision")}
                  disabled={savingReview}
                  className="p-4 rounded-xl bg-[#F5EBDD] border border-[#E6D9C6] text-[#8B6842] font-semibold hover:bg-[#EFE1D0] flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {savingReview ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <RefreshCw size={18} />
                  )}
                  Needs Revision
                </button>

                <button
                  onClick={() => markCard("learned")}
                  disabled={savingReview}
                  className="p-4 rounded-xl bg-[#E5EEE1] border border-[#D1DFC9] text-[#526B55] font-semibold hover:bg-[#DCE8D7] flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {savingReview ? (
                    <Loader2 size={19} className="animate-spin" />
                  ) : (
                    <Check size={19} />
                  )}
                  Mark as Learned
                </button>

              </div>

            </>

          ) : (

            <div className="p-10 text-center bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl">

              <Check size={35} className="mx-auto text-[#829A78] mb-3" />

              <h3 className="text-xl font-bold text-[#344B3B]">
                Revision complete!
              </h3>

              <p className="text-[#85877D] mt-2">
                You've marked all these cards as learned.
              </p>

              <button
                onClick={exitRevision}
                className="mt-5 px-5 py-2 rounded-xl bg-[#526B55] text-white font-semibold"
              >
                View All Flashcards
              </button>

            </div>

          )}

        </div>

      )}


      {/* EMPTY STATE */}

      {!activeDeck && savedDecks.length === 0 && !generating && !loadingDecks && (

        <div className="bg-[#FFFCF5] border border-dashed border-[#CFCDBF] rounded-2xl p-10 text-center">

          <div className="w-16 h-16 rounded-2xl bg-[#E8EDE3] mx-auto flex items-center justify-center mb-4">
            <FileText size={30} className="text-[#829078]" />
          </div>

          <h3 className="text-lg font-bold text-[#344B3B]">
            Ready to study smarter?
          </h3>

          <p className="text-[#85877D] max-w-md mx-auto mt-2">
            Generate your first deck from an uploaded PDF. Your flashcards will be saved automatically.
          </p>

        </div>

      )}

    </div>
  );
}


// ============================================
// STATISTICS CARD
// ============================================

function StatCard({ icon, label, value }) {
  return (
    <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-5">

      <div className="flex items-center gap-2 text-[#829078] mb-3">
        {icon}
        <span className="text-sm font-medium">{label}</span>
      </div>

      <p className="text-3xl font-bold text-[#344B3B]">
        {value}
      </p>

    </div>
  );
}


export default Flashcards;
