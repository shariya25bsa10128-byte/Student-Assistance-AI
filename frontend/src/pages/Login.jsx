
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, GraduationCap, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login(email.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to log in. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F1E9] flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-[#FFFCF5] border border-[#E5E0D5] rounded-3xl p-8 md:p-10 shadow-sm">

        <div className="flex justify-center mb-5">
          <div className="w-14 h-14 bg-[#E8EDE3] rounded-2xl flex items-center justify-center">
            <GraduationCap size={30} className="text-[#526B55]" />
          </div>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-[#344B3B]">
            Welcome
          </h1>
          <p className="text-[#85877D] mt-2">
            Sign in to continue your learning journey.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">

          <div>
            <label className="block text-sm font-medium text-[#526B55] mb-2">
              Email address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
              className="w-full bg-white border border-[#DEDCCF] rounded-xl px-4 py-3 text-[#344B3B] outline-none focus:border-[#789078] focus:ring-2 focus:ring-[#789078]/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#526B55] mb-2">
              Password
            </label>

            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                autoComplete="current-password"
                className="w-full bg-white border border-[#DEDCCF] rounded-xl px-4 py-3 pr-12 text-[#344B3B] outline-none focus:border-[#789078] focus:ring-2 focus:ring-[#789078]/20"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#85877D]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#526B55] hover:bg-[#405943] disabled:opacity-60 text-white rounded-xl py-3.5 font-semibold flex items-center justify-center gap-2 transition"
          >
            {submitting ? "Signing in..." : "Sign in"}
            {!submitting && <ArrowRight size={18} />}
          </button>

        </form>

        <p className="text-center text-sm text-[#85877D] mt-7">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-semibold text-[#526B55] hover:underline"
          >
            Create account
          </Link>
        </p>

      </div>
    </div>
  );
}
