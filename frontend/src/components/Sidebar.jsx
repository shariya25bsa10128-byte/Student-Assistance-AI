
import {
  LayoutDashboard,
  MessageCircle,
  FolderOpen,
  CalendarDays,
  ClipboardList,
  Settings,
  GraduationCap,
  Sparkles,
  History,
  Layers,
} from "lucide-react";

import { NavLink } from "react-router-dom";

const navigation = [
  {
    title: "OVERVIEW",
    items: [
      { name: "Dashboard", path: "/", icon: LayoutDashboard },
      { name: "AI Assistant", path: "/chat", icon: MessageCircle },
    ],
  },
  {
    title: "LEARNING",
    items: [
      { name: "My Documents", path: "/documents", icon: FolderOpen },
      { name: "Study Planner", path: "/planner", icon: CalendarDays },
      { name: "Practice Quiz", path: "/quiz", icon: ClipboardList },
      { name: "Quiz History", path: "/quiz-history", icon: History },
      { name: "AI Flashcards", path: "/flashcards", icon: Layers },
    ],
  },
];

function Sidebar() {
  return (
    <aside className="w-64 min-h-screen bg-[#FFFCF5] border-r border-[#E5E0D5] flex flex-col p-5 shrink-0">

      {/* Logo */}
      <div className="flex items-center gap-3 mb-12 px-1">
        <div className="w-11 h-11 rounded-xl bg-[#E5EDE2] flex items-center justify-center">
          <GraduationCap size={25} className="text-[#54765A]" />
        </div>

        <div>
          <h1 className="font-bold text-[#344B3B] text-lg">
            Student AI
          </h1>
          <p className="text-xs text-[#99988E]">
            Your learning companion
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-9">
        {navigation.map((group) => (
          <div key={group.title}>
            <p className="text-[10px] tracking-[2px] font-semibold text-[#AAA99E] mb-4 px-3">
              {group.title}
            </p>

            <div className="space-y-2">
              {group.items.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === "/"}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition-all ${
                        isActive
                          ? "bg-[#E8EFE5] text-[#405E46] font-semibold"
                          : "text-[#77796F] hover:bg-[#F3F1E9] hover:text-[#344B3B]"
                      }`
                    }
                  >
                    <Icon size={19} strokeWidth={1.8} />
                    {item.name}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Study smarter card */}
      <div className="bg-[#F0EFE5] rounded-2xl p-4 mb-5">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles size={17} className="text-[#A88950]" />
          <span className="text-sm font-semibold text-[#344B3B]">
            Study smarter
          </span>
        </div>

        <p className="text-xs text-[#77796F] leading-relaxed">
          Your personal AI assistant is ready to help you learn.
        </p>
      </div>

      {/* Settings */}
      <div className="border-t border-[#E5E0D5] pt-4">
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-3 text-sm rounded-xl ${
              isActive
                ? "bg-[#E8EFE5] text-[#405E46] font-semibold"
                : "text-[#77796F] hover:bg-[#F3F1E9]"
            }`
          }
        >
          <Settings size={19} />
          Settings
        </NavLink>
      </div>

      {/* Student profile */}
      <div className="mt-5 flex items-center gap-3 px-2">
        <div className="w-10 h-10 rounded-full bg-[#DDE7D9] flex items-center justify-center text-[#405E46] font-semibold">
          S
        </div>

        <div>
          <p className="text-sm font-semibold text-[#344B3B]">
            Student
          </p>
          <p className="text-xs text-[#99988E]">
            Personal workspace
          </p>
        </div>
      </div>

    </aside>
  );
}

export default Sidebar;
