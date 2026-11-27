
import { useEffect, useState } from "react";
import {
  UserRound,
  Mail,
  ShieldCheck,
  LockKeyhole,
  LogOut,
  ChevronRight,
  GraduationCap,
  Settings as SettingsIcon,
  Save,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";


export default function Settings() {
  const {
    student,
    logout,
    updateProfile,
    changePassword,
  } = useAuth();

  const [activeSection, setActiveSection] = useState("profile");

  // PROFILE STATE
  const [fullName, setFullName] = useState(
    student?.full_name || ""
  );

  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMessage, setProfileMessage] = useState(null);

  // PASSWORD STATE
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState(null);

  // Keep the form synchronized with global student information.
  useEffect(() => {
    setFullName(student?.full_name || "");
  }, [student?.full_name]);


  // ============================================
  // SIDEBAR SECTIONS
  // ============================================

  const sections = [
    {
      id: "profile",
      title: "Profile Information",
      description: "Manage your personal information",
      icon: UserRound,
    },
    {
      id: "security",
      title: "Security",
      description: "Manage your password and account",
      icon: ShieldCheck,
    },
  ];


  // ============================================
  // ERROR MESSAGE HELPER
  // ============================================

  const getErrorMessage = (error, fallback) => {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail.map((item) => item.msg).join(", ");
    }

    return fallback;
  };


  // ============================================
  // UPDATE PROFILE
  // ============================================

  const handleProfileUpdate = async (event) => {
    event.preventDefault();

    setProfileMessage(null);

    const trimmedName = fullName.trim();

    if (trimmedName.length < 2) {
      setProfileMessage({
        type: "error",
        text: "Your name must contain at least 2 characters.",
      });
      return;
    }

    if (trimmedName.length > 150) {
      setProfileMessage({
        type: "error",
        text: "Your name cannot exceed 150 characters.",
      });
      return;
    }

    if (trimmedName === student?.full_name) {
      setProfileMessage({
        type: "success",
        text: "Your profile is already up to date.",
      });
      return;
    }

    try {
      setProfileLoading(true);

      await updateProfile(trimmedName);

      setProfileMessage({
        type: "success",
        text: "Your profile has been updated successfully.",
      });

    } catch (error) {
      setProfileMessage({
        type: "error",
        text: getErrorMessage(
          error,
          "Unable to update your profile. Please try again."
        ),
      });

    } finally {
      setProfileLoading(false);
    }
  };


  // ============================================
  // CHANGE PASSWORD
  // ============================================

  const handlePasswordChange = async (event) => {
    event.preventDefault();

    setPasswordMessage(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: "Please fill in all password fields.",
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordMessage({
        type: "error",
        text: "Your new password must contain at least 8 characters.",
      });
      return;
    }

    if (newPassword.length > 128) {
      setPasswordMessage({
        type: "error",
        text: "Your new password cannot exceed 128 characters.",
      });
      return;
    }

    if (newPassword === currentPassword) {
      setPasswordMessage({
        type: "error",
        text: "Your new password must be different from your current password.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: "Your new passwords do not match.",
      });
      return;
    }

    try {
      setPasswordLoading(true);

      const response = await changePassword(
        currentPassword,
        newPassword
      );

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setPasswordMessage({
        type: "success",
        text: response.message || "Password changed successfully.",
      });

    } catch (error) {
      setPasswordMessage({
        type: "error",
        text: getErrorMessage(
          error,
          "Unable to change your password. Please try again."
        ),
      });

    } finally {
      setPasswordLoading(false);
    }
  };


  // ============================================
  // MESSAGE COMPONENT
  // ============================================

  const Message = ({ message }) => {
    if (!message) return null;

    const isSuccess = message.type === "success";

    return (
      <div
        role={isSuccess ? "status" : "alert"}
        className={`flex items-start gap-3 p-4 rounded-xl text-sm ${
          isSuccess
            ? "bg-[#E8EEE3] text-[#526B55]"
            : "bg-[#F8E8E4] text-[#A34F43]"
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="w-5 h-5 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0" />
        )}

        <span>{message.text}</span>
      </div>
    );
  };


  // ============================================
  // PASSWORD INPUT COMPONENT
  // ============================================

  const PasswordField = ({
    label,
    value,
    onChange,
    visible,
    toggleVisibility,
    placeholder,
    autoComplete,
  }) => (
    <div>
      <label className="text-sm font-semibold text-[#526B55]">
        {label}
      </label>

      <div className="mt-2 flex items-center gap-3 border border-[#E5E0D5] rounded-xl bg-white px-4 focus-within:border-[#91A88D]">
        <LockKeyhole className="w-5 h-5 text-[#85877D] shrink-0" />

        <input
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="flex-1 min-w-0 py-4 outline-none bg-transparent text-[#344B3B] placeholder:text-[#A5A69D]"
        />

        <button
          type="button"
          onClick={toggleVisibility}
          className="text-[#85877D] hover:text-[#526B55] transition"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? (
            <EyeOff className="w-5 h-5" />
          ) : (
            <Eye className="w-5 h-5" />
          )}
        </button>
      </div>
    </div>
  );


  // ============================================
  // MAIN UI
  // ============================================

  return (
    <div className="max-w-5xl mx-auto space-y-8">

      {/* PAGE HEADER */}

      <div>
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#E5EBDD] rounded-xl">
            <SettingsIcon className="w-6 h-6 text-[#526B55]" />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-[#344B3B]">
              Settings
            </h1>

            <p className="text-[#85877D] mt-1">
              Manage your account and personal preferences.
            </p>
          </div>
        </div>
      </div>


      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* SIDEBAR */}

        <div className="bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-4 space-y-2">

          {sections.map((section) => {
            const Icon = section.icon;

            return (
              <button
                key={section.id}
                onClick={() => setActiveSection(section.id)}
                className={`w-full flex items-center gap-3 p-4 rounded-xl text-left transition ${
                  activeSection === section.id
                    ? "bg-[#E8EEE3] text-[#344B3B]"
                    : "text-[#77796F] hover:bg-[#F4F1E9]"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />

                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">
                    {section.title}
                  </p>

                  <p className="text-xs opacity-70 mt-1">
                    {section.description}
                  </p>
                </div>

                <ChevronRight className="w-4 h-4" />
              </button>
            );
          })}

        </div>


        {/* MAIN CONTENT */}

        <div className="md:col-span-2 bg-[#FFFCF5] border border-[#E5E0D5] rounded-2xl p-6 md:p-8">

          {/* ================================== */}
          {/* PROFILE SECTION */}
          {/* ================================== */}

          {activeSection === "profile" && (
            <div className="space-y-6">

              <div>
                <h2 className="text-xl font-bold text-[#344B3B]">
                  Profile Information
                </h2>

                <p className="text-sm text-[#85877D] mt-1">
                  Update your personal account information.
                </p>
              </div>


              {/* PROFILE AVATAR */}

              <div className="flex items-center gap-4 p-5 bg-[#F4F1E9] rounded-2xl">

                <div className="w-14 h-14 rounded-full bg-[#DCE6D6] flex items-center justify-center">
                  <GraduationCap className="w-7 h-7 text-[#526B55]" />
                </div>

                <div>
                  <h3 className="font-bold text-lg text-[#344B3B]">
                    {student?.full_name || "Student"}
                  </h3>

                  <p className="text-sm text-[#85877D]">
                    Student Account
                  </p>
                </div>

              </div>


              {/* EDIT PROFILE FORM */}

              <form
                onSubmit={handleProfileUpdate}
                className="space-y-5"
              >

                <div>
                  <label
                    htmlFor="fullName"
                    className="text-sm font-semibold text-[#526B55]"
                  >
                    Full Name
                  </label>

                  <div className="mt-2 flex items-center gap-3 p-4 border border-[#E5E0D5] rounded-xl bg-white focus-within:border-[#91A88D]">
                    <UserRound className="w-5 h-5 text-[#85877D]" />

                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(event) => {
                        setFullName(event.target.value);
                        setProfileMessage(null);
                      }}
                      maxLength={150}
                      placeholder="Enter your full name"
                      className="flex-1 min-w-0 outline-none bg-transparent text-[#344B3B]"
                    />
                  </div>
                </div>


                <div>
                  <label className="text-sm font-semibold text-[#526B55]">
                    Email Address
                  </label>

                  <div className="mt-2 flex items-center gap-3 p-4 border border-[#E5E0D5] rounded-xl bg-[#F4F1E9]">
                    <Mail className="w-5 h-5 text-[#85877D]" />

                    <span className="text-[#77796F] break-all flex-1">
                      {student?.email || "Not available"}
                    </span>

                    <span className="text-xs text-[#85877D]">
                      Verified account
                    </span>
                  </div>

                  <p className="text-xs text-[#85877D] mt-2">
                    Your registered email address cannot be changed here.
                  </p>
                </div>


                <Message message={profileMessage} />


                <button
                  type="submit"
                  disabled={profileLoading}
                  className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#526B55] text-white font-semibold hover:bg-[#425944] disabled:opacity-60 disabled:cursor-not-allowed transition"
                >
                  {profileLoading ? (
                    <>
                      <LoaderCircle className="w-5 h-5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-5 h-5" />
                      Save Changes
                    </>
                  )}
                </button>

              </form>

            </div>
          )}


          {/* ================================== */}
          {/* SECURITY SECTION */}
          {/* ================================== */}

          {activeSection === "security" && (
            <div className="space-y-6">

              <div>
                <h2 className="text-xl font-bold text-[#344B3B]">
                  Security
                </h2>

                <p className="text-sm text-[#85877D] mt-1">
                  Keep your account secure by updating your password.
                </p>
              </div>


              {/* SECURITY INFORMATION */}

              <div className="flex items-start gap-4 p-5 bg-[#F4F1E9] rounded-2xl">

                <div className="p-3 bg-[#E5EBDD] rounded-xl">
                  <ShieldCheck className="w-6 h-6 text-[#526B55]" />
                </div>

                <div>
                  <h3 className="font-semibold text-[#344B3B]">
                    Account Protection
                  </h3>

                  <p className="text-sm text-[#85877D] mt-1">
                    Your account is protected with password hashing
                    and authenticated access.
                  </p>
                </div>

              </div>


              {/* CHANGE PASSWORD FORM */}

              <form
                onSubmit={handlePasswordChange}
                className="space-y-5"
              >

                <div>
                  <h3 className="font-semibold text-[#344B3B]">
                    Change Password
                  </h3>

                  <p className="text-xs text-[#85877D] mt-1">
                    Choose a strong password with at least 8 characters.
                  </p>
                </div>


                <PasswordField
                  label="Current Password"
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    setPasswordMessage(null);
                  }}
                  visible={showCurrentPassword}
                  toggleVisibility={() =>
                    setShowCurrentPassword(!showCurrentPassword)
                  }
                  placeholder="Enter your current password"
                  autoComplete="current-password"
                />


                <PasswordField
                  label="New Password"
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    setPasswordMessage(null);
                  }}
                  visible={showNewPassword}
                  toggleVisibility={() =>
                    setShowNewPassword(!showNewPassword)
                  }
                  placeholder="Enter your new password"
                  autoComplete="new-password"
                />


                <PasswordField
                  label="Confirm New Password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setPasswordMessage(null);
                  }}
                  visible={showConfirmPassword}
                  toggleVisibility={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                />


                <Message message={passwordMessage} />


                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#526B55] text-white font-semibold hover:bg-[#425944] disabled:opacity-60 disabled:cursor-not-allowed transition"
                >
                  {passwordLoading ? (
                    <>
                      <LoaderCircle className="w-5 h-5 animate-spin" />
                      Updating Password...
                    </>
                  ) : (
                    <>
                      <LockKeyhole className="w-5 h-5" />
                      Update Password
                    </>
                  )}
                </button>

              </form>


              {/* LOGOUT */}

              <div className="border-t border-[#E5E0D5] pt-6">

                <h3 className="font-semibold text-[#344B3B]">
                  Sign Out
                </h3>

                <p className="text-sm text-[#85877D] mt-1">
                  Sign out of your Student Assistance AI account.
                </p>

                <button
                  onClick={logout}
                  className="mt-4 flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F8E8E4] text-[#A34F43] font-semibold hover:bg-[#F2DCD6] transition"
                >
                  <LogOut className="w-4 h-4" />
                  Log Out
                </button>

              </div>

            </div>
          )}

        </div>
      </div>
    </div>
  );
}
