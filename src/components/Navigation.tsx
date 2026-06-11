import React, { useState } from "react";
import { motion } from "motion/react";
import { 
  Compass, Rss, Users, MessageSquare, Shield, Bell, LogOut,
  Sliders, Settings, MapPin, BadgeHelp, CheckCircle, Flame,
  Sun, Moon
} from "lucide-react";

interface NavigationProps {
  currentTab: string;
  onChangeTab: (tab: string) => void;
  user: any;
  profile: any;
  notificationsCount: number;
  onLogout: () => void;
  onOpenEditProfile: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function Navigation({ 
  currentTab, 
  onChangeTab, 
  user, 
  profile, 
  notificationsCount, 
  onLogout,
  onOpenEditProfile,
  theme,
  onToggleTheme
}: NavigationProps) {

  return (
    <div className={`w-full md:w-64 backdrop-blur-md border-b md:border-b-0 md:border-r flex flex-col justify-between py-6 px-4 shrink-0 transition-all z-20 ${
      theme === "light" 
        ? "bg-white/95 border-slate-200 text-slate-800" 
        : "bg-slate-955/90 border-slate-900 bg-slate-950/80 text-white"
    }`}>
      
      {/* Brand Profile Block */}
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-400 to-purple-600 flex items-center justify-center shadow-md">
            <Flame className="w-5 h-5 text-black animate-pulse" />
          </div>
          <div>
            <h1 className={`text-sm font-black tracking-wide ${theme === "light" ? "text-slate-950" : "text-white"}`}>SocialSphere</h1>
            <span className="text-[10px] text-cyan-500 font-mono">v1.11 SECURE</span>
          </div>
        </div>
        
        {/* User Card */}
        <div className={`p-3.5 rounded-xl space-y-3 border transition-all ${
          theme === "light" 
            ? "bg-slate-50 border-slate-200 shadow-sm text-slate-800" 
            : "bg-slate-900/60 border-slate-900 text-slate-200"
        }`}>
          <div className="flex items-center gap-3">
            <div className="relative">
              <img 
                src={profile?.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250"}
                alt="Me" 
                referrerPolicy="no-referrer"
                className={`w-10 h-10 rounded-full object-cover border ${theme === "light" ? "border-slate-300" : "border-slate-700/80"}`}
              />
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-slate-900 rounded-full" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className={`text-xs font-semibold truncate max-w-[100px] ${theme === "light" ? "text-slate-900" : "text-white"}`}>
                  {user?.fullname}
                </span>
                {user?.isVerified && (
                  <CheckCircle className="w-3.5 h-3.5 text-cyan-500 fill-cyan-500/10 shrink-0" />
                )}
              </div>
              <p className={`text-[10px] font-mono truncate ${theme === "light" ? "text-slate-500" : "text-slate-400"}`}>
                @{user?.username}
              </p>
            </div>
          </div>

          <div className={`flex items-center gap-1.5 text-[10px] font-mono px-2 py-1 rounded ${
            theme === "light" 
              ? "bg-slate-200/50 text-slate-700 border border-slate-200/30" 
              : "bg-slate-950 text-slate-400"
          }`}>
            <MapPin className="w-3.5 h-3.5 text-rose-500 animate-bounce" />
            <span className="truncate">{user?.city || "San Francisco"}</span>
          </div>

          <button 
            onClick={onOpenEditProfile}
            className={`w-full py-1.5 text-[10px] rounded border transition-all font-semibold flex items-center justify-center gap-1 ${
              theme === "light" 
                ? "bg-white hover:bg-slate-100 text-slate-700 border-slate-200 hover:text-slate-900" 
                : "bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-800/80 hover:text-white"
            }`}
          >
            <Sliders className="w-3 h-3" /> Edit Profile
          </button>
        </div>

        {/* Navigation Options List */}
        <nav className="space-y-1">
          <button 
            onClick={() => onChangeTab("feed")}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
              currentTab === "feed" 
                ? theme === "light"
                  ? "bg-cyan-50 border-l-2 border-cyan-500 text-cyan-900 shadow-sm"
                  : "bg-gradient-to-r from-cyan-900/40 to-transparent border-l-2 border-cyan-400 text-white" 
                : theme === "light"
                  ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  : "text-slate-400 hover:text-white hover:bg-slate-900/30"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Rss className="w-4 h-4 text-cyan-500" /> Community Feed
            </span>
          </button>

          <button 
            onClick={() => onChangeTab("discovery")}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
              currentTab === "discovery" 
                ? theme === "light"
                  ? "bg-cyan-50 border-l-2 border-cyan-500 text-cyan-900 shadow-sm"
                  : "bg-gradient-to-r from-cyan-900/40 to-transparent border-l-2 border-cyan-400 text-white" 
                : theme === "light"
                  ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  : "text-slate-400 hover:text-white hover:bg-slate-900/30"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Compass className="w-4 h-4 text-cyan-500" /> Discover Nearby
            </span>
            <span className="px-1.5 py-0.5 bg-cyan-500/15 text-cyan-600 text-[9px] rounded font-mono">50KM</span>
          </button>

          <button 
            onClick={() => onChangeTab("friends")}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
              currentTab === "friends" 
                ? theme === "light"
                  ? "bg-cyan-50 border-l-2 border-cyan-500 text-cyan-900 shadow-sm"
                  : "bg-gradient-to-r from-cyan-900/40 to-transparent border-l-2 border-cyan-400 text-white" 
                : theme === "light"
                  ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  : "text-slate-400 hover:text-white hover:bg-slate-900/30"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-cyan-500" /> Friend Circle
            </span>
            {notificationsCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            )}
          </button>

          <button 
            onClick={() => onChangeTab("chats")}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
              currentTab === "chats" 
                ? theme === "light"
                  ? "bg-cyan-50 border-l-2 border-cyan-500 text-cyan-900 shadow-sm"
                  : "bg-gradient-to-r from-cyan-900/40 to-transparent border-l-2 border-cyan-400 text-white" 
                : theme === "light"
                  ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  : "text-slate-400 hover:text-white hover:bg-slate-900/30"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <MessageSquare className="w-4 h-4 text-cyan-500" /> Active Chats
            </span>
          </button>

          {/* ADMIN GATE */}
          {user?.isAdmin && (
            <button 
              onClick={() => onChangeTab("admin")}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                currentTab === "admin" 
                  ? theme === "light"
                    ? "bg-rose-50 border-l-2 border-rose-500 text-rose-900"
                    : "bg-gradient-to-r from-rose-900/30 to-transparent border-l-2 border-rose-500 text-white animate-pulse" 
                  : theme === "light"
                    ? "text-rose-600 hover:text-rose-900 hover:bg-rose-50/50"
                    : "text-rose-400 hover:text-rose-200 hover:bg-rose-950/20"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-rose-500" /> Admin Panel
              </span>
              <span className="px-1.5 py-0.5 bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[8px] rounded font-mono font-bold uppercase">Staff</span>
            </button>
          )}
        </nav>
      </div>

      {/* Theme Selection + Logout Navigation footer */}
      <div className={`pt-4 border-t space-y-2 mt-auto ${theme === "light" ? "border-slate-200" : "border-slate-900/80"}`}>
        
        {/* Dynamic Theme Toggle Action */}
        <button 
          onClick={onToggleTheme}
          className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-all font-semibold ${
            theme === "light" 
              ? "text-slate-700 hover:bg-slate-100 hover:text-slate-900" 
              : "text-slate-400 hover:bg-slate-900/40 hover:text-white"
          }`}
        >
          <span className="flex items-center gap-2">
            {theme === "light" ? (
              <>
                <Sun className="w-4 h-4 text-amber-500 animate-spin-slow" />
                <span>Light Theme</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-cyan-400" />
                <span>Dark Theme</span>
              </>
            )}
          </span>
          <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold ${
            theme === "light" ? "bg-slate-100 text-slate-800" : "bg-slate-900 text-slate-400"
          }`}>
            {theme === "light" ? "ACTIVE" : "DARK"}
          </span>
        </button>

        <button 
          onClick={onLogout}
          className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs rounded-xl transition-all font-semibold ${
            theme === "light"
              ? "text-slate-500 hover:text-rose-600 hover:bg-rose-50"
              : "text-slate-500 hover:text-rose-400 hover:bg-rose-950/20"
          }`}
        >
          <LogOut className={`w-4 h-4 ${theme === "light" ? "text-slate-400" : "text-slate-500"}`} /> Sign Out Session
        </button>
      </div>

    </div>
  );
}
