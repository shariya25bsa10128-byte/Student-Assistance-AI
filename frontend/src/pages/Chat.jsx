
import { useState, useEffect, useRef } from "react";

import {
  Sparkles,
  Send,
  Plus,
  Paperclip,
  BookOpen,
  Bot,
  User,
  X,
  Globe,
  LoaderCircle,
  AlertCircle,
  Copy,
  Check,
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

import "katex/dist/katex.min.css";

import { sendChatMessage } from "../services/api";

function extractText(content) {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === "string") return block;
        if (block?.type === "text") return block.text || "";
        return "";
      })
      .filter(Boolean)
      .join("\n\n");
  }

  return String(content ?? "");
}

function normalizeMath(content) {
  if (!content) return "";

  let text = content;

  text = text.replace(
    /```math\s*([\s\S]*?)```/gi,
    (_, equation) => "\n\n$$\n" + equation.trim() + "\n$$\n\n"
  );

  text = text.replace(
    /\\\[([\s\S]*?)\\\]/g,
    (_, equation) => "\n\n$$\n" + equation.trim() + "\n$$\n\n"
  );

  text = text.replace(
    /\\\(([\s\S]*?)\\\)/g,
    (_, equation) => "$" + equation.trim() + "$"
  );

  text = text.replace(/\n{3,}/g, "\n\n");

  return text.trim();
}

const markdownComponents = {
  h1: ({ children }) => (
    <h1 className="text-2xl font-bold text-[#344B3B] mt-7 mb-4">
      {children}
    </h1>
  ),

  h2: ({ children }) => (
    <h2 className="text-xl font-bold text-[#405E46] mt-6 mb-3">
      {children}
    </h2>
  ),

  h3: ({ children }) => (
    <h3 className="text-base font-semibold text-[#405E46] mt-5 mb-2">
      {children}
    </h3>
  ),

  p: ({ children }) => (
    <p className="my-3 leading-7 text-[#555B52]">
      {children}
    </p>
  ),

  strong: ({ children }) => (
    <strong className="font-semibold text-[#344B3B]">
      {children}
    </strong>
  ),

  ul: ({ children }) => (
    <ul className="list-disc pl-6 my-4 space-y-2">
      {children}
    </ul>
  ),

  ol: ({ children }) => (
    <ol className="list-decimal pl-6 my-4 space-y-2">
      {children}
    </ol>
  ),

  li: ({ children }) => (
    <li className="pl-1 leading-7">
      {children}
    </li>
  ),

  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-[#A8BBA5] pl-4 py-1 my-4 italic text-[#73796D]">
      {children}
    </blockquote>
  ),

  pre: ({ children }) => (
    <pre className="bg-[#EAE8DF] rounded-xl p-4 overflow-x-auto my-4 text-xs leading-6">
      {children}
    </pre>
  ),

  code: ({ children, className }) => {
    const isBlock = Boolean(className);

    return (
      <code
        className={
          isBlock
            ? "font-mono text-xs"
            : "bg-[#EAE8DF] rounded px-1.5 py-0.5 text-[#54765A] font-mono text-xs"
        }
      >
        {children}
      </code>
    );
  },

  table: ({ children }) => (
    <div className="overflow-x-auto my-5 rounded-xl border border-[#E5E0D5]">
      <table className="w-full border-collapse text-sm">
        {children}
      </table>
    </div>
  ),

  th: ({ children }) => (
    <th className="bg-[#E8EFE5] text-[#344B3B] font-semibold p-3 text-left border-b border-[#E5E0D5]">
      {children}
    </th>
  ),

  td: ({ children }) => (
    <td className="p-3 border-b border-[#E5E0D5]">
      {children}
    </td>
  ),

  hr: () => (
    <hr className="my-6 border-[#E5E0D5]" />
  ),
};


function Chat() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("General AI");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState(null);

  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, isLoading]);

  const newChat = () => {
    if (isLoading) return;

    setMessages([]);
    setInput("");
    setError("");
  };

  const sendMessage = async (event) => {
    event?.preventDefault();

    const messageText = input.trim();

    if (!messageText || isLoading) return;

    const userMessage = {
      id: Date.now(),
      role: "user",
      content: messageText,
    };

    setMessages((previous) => [
      ...previous,
      userMessage,
    ]);

    setInput("");
    setError("");
    setIsLoading(true);

    try {
      const result = await sendChatMessage(messageText);

      const responseText = normalizeMath(
        extractText(result.response)
      );

      console.log("AI RESPONSE:", result.response);
      console.log("NORMALIZED RESPONSE:", responseText);

      if (!responseText.trim()) {
        throw new Error("The AI returned an empty response.");
      }

      const assistantMessage = {
        id: Date.now() + 1,
        role: "assistant",
        provider: "openai",
        content: responseText,
      };

      setMessages((previous) => [
        ...previous,
        assistantMessage,
      ]);

    } catch (err) {
      console.error("Chat request failed:", err);

      const errorMessage =
        err.response?.data?.detail ||
        err.message ||
        "Something went wrong. Please try again.";

      setError(
        typeof errorMessage === "string"
          ? errorMessage
          : JSON.stringify(errorMessage)
      );

    } finally {
      setIsLoading(false);
      textareaRef.current?.focus();
    }
  };

  const copyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.content);

      setCopiedId(message.id);

      setTimeout(() => {
        setCopiedId(null);
      }, 2000);

    } catch (err) {
      console.error("Unable to copy:", err);
      setError("Unable to copy the response.");
    }
  };

  const suggestions = [
    "Explain a difficult engineering concept",
    "Help me prepare for examinations",
    "Explain Bernoulli's principle",
    "Generate practice questions",
  ];

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] max-w-6xl mx-auto">

      {/* HEADER */}
      <div className="flex items-center justify-between pb-5 border-b border-[#E5E0D5]">

        <div>
          <h1 className="text-2xl font-bold text-[#344B3B]">
            AI Assistant
          </h1>

          <p className="text-sm text-[#929388] mt-1">
            Your intelligent academic companion
          </p>
        </div>

        <div className="flex items-center gap-3">

          {/* OPENAI INDICATOR */}
          <div className="flex items-center gap-2 bg-[#FFFCF5] border border-[#E5E0D5] rounded-xl px-4 py-2.5 text-sm text-[#54765A]">
            <Sparkles size={16} />
            <span>OpenAI</span>
          </div>

          {/* NEW CHAT */}
          <button
            onClick={newChat}
            disabled={isLoading}
            className="flex items-center gap-2 bg-[#54765A] hover:bg-[#405E46] disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm transition-all"
          >
            <Plus size={17} />

            <span className="hidden sm:inline">
              New Chat
            </span>
          </button>

        </div>
      </div>

      {/* CHAT MODES */}
      <div className="flex items-center gap-2 py-4">

        <button
          onClick={() => setMode("General AI")}
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-all ${
            mode === "General AI"
              ? "bg-[#E5EDE2] text-[#405E46]"
              : "bg-[#FFFCF5] border border-[#E5E0D5] text-[#85877D]"
          }`}
        >
          <Globe size={15} />
          General AI
        </button>

        <button
          onClick={() => setMode("My Documents")}
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-all ${
            mode === "My Documents"
              ? "bg-[#E5EDE2] text-[#405E46]"
              : "bg-[#FFFCF5] border border-[#E5E0D5] text-[#85877D]"
          }`}
        >
          <BookOpen size={15} />
          My Documents
        </button>

      </div>

      {/* CONVERSATION AREA */}
      <div className="flex-1 overflow-y-auto py-6">

        {messages.length === 0 ? (

          <div className="h-full min-h-[350px] flex flex-col items-center justify-center text-center px-5">

            <div className="w-16 h-16 rounded-2xl bg-[#E5EDE2] flex items-center justify-center mb-6">
              <Sparkles size={30} className="text-[#54765A]" />
            </div>

            <h2 className="text-2xl font-bold text-[#344B3B]">
              What would you like to learn today?
            </h2>

            <p className="text-sm text-[#929388] mt-3 max-w-md leading-relaxed">
              Ask academic questions, explore difficult concepts,
              or get help understanding your study materials.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-9 w-full max-w-xl">

              {suggestions.map((suggestion) => (

                <button
                  key={suggestion}
                  onClick={() => setInput(suggestion)}
                  className="text-left bg-[#FFFCF5] border border-[#E5E0D5] hover:border-[#A8BBA5] rounded-xl p-4 text-sm text-[#666A60] transition-all"
                >
                  <Sparkles
                    size={15}
                    className="text-[#78947B] mb-2"
                  />

                  {suggestion}
                </button>

              ))}

            </div>

          </div>

        ) : (

          <div className="max-w-3xl mx-auto space-y-8">

            {messages.map((message) => (

              <div
                key={message.id}
                className="flex gap-3 sm:gap-4"
              >

                {/* AVATAR */}
                <div
                  className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
                    message.role === "user"
                      ? "bg-[#E8EFE5]"
                      : "bg-[#E9E4D6]"
                  }`}
                >
                  {message.role === "user" ? (
                    <User
                      size={18}
                      className="text-[#54765A]"
                    />
                  ) : (
                    <Bot
                      size={18}
                      className="text-[#A88950]"
                    />
                  )}
                </div>

                {/* MESSAGE CONTENT */}
                <div className="flex-1 min-w-0 pt-1">

                  <div className="flex items-center justify-between mb-2">

                    <div>
                      <p className="text-sm font-semibold text-[#344B3B]">
                        {message.role === "user"
                          ? "You"
                          : "AI Assistant"}
                      </p>

                      {message.role === "assistant" && (
                        <p className="text-[10px] text-[#A39F91] mt-0.5">
                          OpenAI
                        </p>
                      )}
                    </div>

                    {message.role === "assistant" && (
                      <button
                        onClick={() => copyMessage(message)}
                        title="Copy response"
                        className="text-[#929388] hover:text-[#54765A] p-2"
                      >
                        {copiedId === message.id ? (
                          <Check size={15} />
                        ) : (
                          <Copy size={15} />
                        )}
                      </button>
                    )}

                  </div>

                  {/* USER MESSAGE */}
                  {message.role === "user" ? (

                    <p className="text-sm text-[#666A60] leading-7 whitespace-pre-wrap">
                      {message.content}
                    </p>

                  ) : (

                    /* AI MARKDOWN + KATEX */
                    <div className="text-sm text-[#555B52] leading-7 break-words

                      [&_.katex-display]:overflow-x-auto
                      [&_.katex-display]:overflow-y-hidden
                      [&_.katex-display]:py-4
                      [&_.katex-display]:my-5
                      [&_.katex-display]:text-center
                      [&_.katex]:text-[#344B3B]

                      [&_h1]:text-xl
                      [&_h1]:font-bold
                      [&_h1]:text-[#344B3B]
                      [&_h1]:my-4

                      [&_h2]:text-lg
                      [&_h2]:font-bold
                      [&_h2]:text-[#405E46]
                      [&_h2]:my-4

                      [&_h3]:text-base
                      [&_h3]:font-semibold
                      [&_h3]:text-[#405E46]
                      [&_h3]:my-3

                      [&_p]:my-3

                      [&_strong]:font-semibold
                      [&_strong]:text-[#344B3B]

                      [&_ul]:list-disc
                      [&_ul]:pl-6
                      [&_ul]:my-3

                      [&_ol]:list-decimal
                      [&_ol]:pl-6
                      [&_ol]:my-3

                      [&_li]:my-1

                      [&_blockquote]:border-l-4
                      [&_blockquote]:border-[#A8BBA5]
                      [&_blockquote]:pl-4
                      [&_blockquote]:italic
                      [&_blockquote]:my-4

                      [&_hr]:my-5
                      [&_hr]:border-[#E5E0D5]
                    ">

                      <ReactMarkdown
                        remarkPlugins={[
                          remarkGfm,
                          remarkMath,
                        ]}
                        rehypePlugins={[
                          rehypeKatex,
                        ]}
                        components={markdownComponents}
                      >
                        {message.content}
                      </ReactMarkdown>

                    </div>

                  )}

                </div>

              </div>

            ))}

            {/* LOADING INDICATOR */}
            {isLoading && (

              <div className="flex gap-4">

                <div className="w-9 h-9 shrink-0 rounded-xl bg-[#E9E4D6] flex items-center justify-center">
                  <Bot size={18} className="text-[#A88950]" />
                </div>

                <div className="pt-2">

                  <p className="text-sm font-semibold text-[#344B3B] mb-3">
                    AI Assistant is thinking...
                  </p>

                  <div className="flex items-center gap-2">
                    <LoaderCircle
                      size={17}
                      className="animate-spin text-[#54765A]"
                    />

                    <span className="text-xs text-[#929388]">
                      Generating your answer
                    </span>
                  </div>

                </div>

              </div>

            )}

            <div ref={chatEndRef} />

          </div>

        )}

      </div>

      {/* ERROR MESSAGE */}
      {error && (

        <div className="mb-3 flex items-start gap-2 bg-[#FBEAE6] border border-[#EBC8BE] rounded-xl p-3 text-sm text-[#A44D3F]">

          <AlertCircle size={17} className="shrink-0 mt-0.5" />

          <div className="flex-1 break-words">
            {error}
          </div>

          <button onClick={() => setError("")}>
            <X size={16} />
          </button>

        </div>

      )}

      {/* MESSAGE INPUT */}
      <form
        onSubmit={sendMessage}
        className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-3 shadow-sm mb-2"
      >

        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              sendMessage(e);
            }
          }}
          placeholder="Ask anything about your studies..."
          rows={2}
          disabled={isLoading}
          className="w-full bg-transparent resize-none outline-none text-sm text-[#42463F] placeholder:text-[#B1B0A5] px-2 py-2 disabled:opacity-60"
        />

        <div className="flex items-center justify-between px-1 pt-2 border-t border-[#EEEAE0]">

          <div className="flex items-center gap-2">

            <button
              type="button"
              disabled
              title="PDF upload integration is coming next"
              className="flex items-center gap-2 text-xs text-[#AAA99E] px-2 py-2 cursor-not-allowed"
            >
              <Paperclip size={16} />

              <span className="hidden sm:inline">
                Attach file
              </span>
            </button>

            <span className="text-[11px] text-[#AAA99E]">
              {mode}
            </span>

          </div>

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="bg-[#54765A] hover:bg-[#405E46] disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl p-3 transition-all"
            title="Send message"
          >
            {isLoading ? (
              <LoaderCircle
                size={17}
                className="animate-spin"
              />
            ) : (
              <Send size={17} />
            )}
          </button>

        </div>

      </form>

      <p className="text-center text-[10px] text-[#AAA99E] pb-1">
        AI-generated responses may contain errors.
        Verify important academic information.
      </p>

    </div>
  );
}

export default Chat;
