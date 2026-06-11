import React, { useState, useEffect } from "react";
import { AuthScreens } from "./components/AuthScreens";
import { Navigation } from "./components/Navigation";
import { FeedSection } from "./components/FeedSection";
import { DiscoverySection } from "./components/DiscoverySection";
import { FriendsSection } from "./components/FriendsSection";
import { ChatSection } from "./components/ChatSection";
import { AdminPanel } from "./components/AdminPanel";
import { ProfileEditModal } from "./components/ProfileEditModal";
import { ClientSocket, apiCall } from "./utils";
import { Bell, ShieldAlert, Sparkles, AlertTriangle, Compass, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { auth, onAuthStateChanged, signOut } from "./firebase";

export default function App() {
  // Session States
  const [session, setSession] = useState<{
    user: any;
    profile: any;
    location: any;
  } | null>(null);
  const [firebaseChecked, setFirebaseChecked] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("dark");

  // Sync theme hook when session changes
  useEffect(() => {
    if (session?.user?.theme) {
      setTheme(session.user.theme);
    } else {
      setTheme("dark");
    }
  }, [session?.user?.theme]);

  const handleToggleTheme = async () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);

    if (session?.user) {
      const updatedUser = { ...session.user, theme: nextTheme };
      const updatedSession = { ...session, user: updatedUser };
      setSession(updatedSession);
      localStorage.setItem("social_sphere_session", JSON.stringify(updatedSession));

      try {
        await apiCall("/api/users/theme", "PUT", { userId: session.user.id, theme: nextTheme });
      } catch (e) {
        console.error("Theme sync unsuccessful:", e);
      }
    }
  };

  // Active Tab View State
  const [currentTab, setCurrentTab] = useState<string>("feed");
  
  // Modals & UI States
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [notificationsCount, setNotificationsCount] = useState(0);
  
  // Custom WebSocket Instance
  const [socketInstance, setSocketInstance] = useState<ClientSocket | null>(null);

  // 1. Monitor Firebase Auth state change and reconcile with localStorage session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      const saved = localStorage.getItem("social_sphere_session");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (fbUser && fbUser.email === parsed.user.email) {
            // Secure re-authentication check succeeded!
            setSession(parsed);
          } else {
            // Check failed (no fbUser or mismatch)
            console.warn("Recheck failed or credentials mismatched. Purging session.");
            localStorage.removeItem("social_sphere_session");
            setSession(null);
          }
        } catch (e) {
          console.error("Local session parsing or verification breakdown:", e);
          localStorage.removeItem("social_sphere_session");
          setSession(null);
        }
      } else {
        setSession(null);
      }
      setFirebaseChecked(true); // Firebase initialization complete
    });

    return () => unsubscribe();
  }, []);

  // 2. Establish and manage raw socket pipelines upon active session state changes
  useEffect(() => {
    if (!session?.user) {
      if (socketInstance) {
        socketInstance.close();
        setSocketInstance(null);
      }
      return;
    }

    // Spawn new connection
    const clientWS = new ClientSocket(session.user.id);
    clientWS.connect();
    setSocketInstance(clientWS);

    // Fetch initial profile stats or notifications count
    fetchNotifications();

    // Clean up
    return () => {
      clientWS.close();
    };
  }, [session?.user?.id]);

  const fetchNotifications = async () => {
    if (!session?.user) return;
    try {
      const notices = await apiCall(`/api/notifications?userId=${session.user.id}`);
      // Count unread ones
      const unread = notices.filter((n: any) => !n.isRead).length;
      setNotificationsCount(unread);
    } catch (e) {}
  };

  const handleLoginSuccess = (data: typeof session) => {
    setSession(data);
    localStorage.setItem("social_sphere_session", JSON.stringify(data));
  };

  const handleLogout = async () => {
    localStorage.removeItem("social_sphere_session");
    setSession(null);
    setCurrentTab("feed");
    if (socketInstance) {
      socketInstance.close();
      setSocketInstance(null);
    }
    try {
      await signOut(auth);
    } catch (e) {
      console.error("Firebase signout error:", e);
    }
  };

  const handleProfileSaveSuccess = (updatedProfile: any, updatedUser: any) => {
    if (!session) return;
    const fresh = {
      ...session,
      profile: updatedProfile,
      user: {
        ...session.user,
        ...updatedUser
      }
    };
    setSession(fresh);
    localStorage.setItem("social_sphere_session", JSON.stringify(fresh));
  };

  const clearNotificationsBadge = async () => {
    if (!session?.user) return;
    try {
      await apiCall(`/api/notifications/clear`, "POST", { userId: session.user.id });
      setNotificationsCount(0);
    } catch (e) {}
  };

  // Show stylized loading curtain during initial Firebase recheck
  if (!firebaseChecked) {
    return (
      <div id="reauth-loader" className="min-h-screen w-full flex flex-col justify-center items-center bg-[#080d1a] relative font-sans text-white">
        <div className="absolute inset-0 bg-[#060a14] opacity-80" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-cyan-400/5 blur-[120px]" />
        <div className="z-10 flex flex-col items-center gap-4 text-center">
          <div className="relative flex items-center justify-center">
            <div className="w-12 h-12 border-2 border-t-cyan-400 border-r-cyan-400 border-slate-800 rounded-full animate-spin" />
            <div className="absolute w-8 h-8 border border-purple-500/30 rounded-full animate-pulse" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold tracking-wide text-slate-200">Checking Security Integrity...</h2>
            <p className="text-[10px] text-slate-500 font-mono scale-95">Verifying credentials with Firebase Cryptographical Authority</p>
          </div>
        </div>
      </div>
    );
  }

  // If session is absent, render interactive signup/login flow
  if (!session) {
    return <AuthScreens onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div id="application-container" className={`h-screen w-full flex flex-col md:flex-row overflow-hidden select-none font-sans relative transition-all duration-300 ${
      theme === "light" 
        ? "bg-slate-100 text-slate-900" 
        : "bg-[#080d1a] text-slate-100"
    }`}>
      
      {/* Background Ambience and Overlay layers */}
      <div className={`absolute inset-x-0 top-0 h-[500px] pointer-events-none transition-all duration-300 ${
        theme === "light" 
          ? "bg-gradient-to-b from-cyan-100/10 via-slate-100/1 to-transparent" 
          : "bg-gradient-to-b from-cyan-950/10 via-purple-950/5 to-transparent"
      }`} />

      {/* Navigation Left Sidebar */}
      <Navigation 
        currentTab={currentTab} 
        onChangeTab={(tab) => {
          setCurrentTab(tab);
          if (tab === "friends" || tab === "feed") {
            clearNotificationsBadge();
          }
        }} 
        user={session.user} 
        profile={session.profile} 
        notificationsCount={notificationsCount} 
        onLogout={handleLogout} 
        onOpenEditProfile={() => setIsEditProfileOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      {/* Dynamic Render Section based on active layout tab */}
      <main id="view-viewport" className={`flex-1 flex flex-col min-w-0 z-10 transition-all duration-300 ${
        theme === "light" ? "bg-[#f8fafc]/95" : "bg-[#060a14]/90"
      }`}>
        
        {/* Top Header Controls bar */}
        <header className={`p-4 px-6 md:px-8 border-b backdrop-blur-md flex items-center justify-between shrink-0 transition-all duration-300 ${
          theme === "light" 
            ? "border-slate-200 bg-white/40" 
            : "border-slate-900/60 bg-[#080d1a]/40"
        }`}>
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border tracking-widest font-extrabold ${
              theme === "light" 
                ? "bg-cyan-50/80 text-cyan-600 border-cyan-200/50" 
                : "bg-cyan-950 text-cyan-400 border-cyan-800/10"
            }`}>Active Channel</span>
            <span className="text-xs text-slate-1000 text-slate-500 font-mono">•</span>
            <span className={`text-xs font-sans font-medium capitalize ${theme === "light" ? "text-slate-600" : "text-slate-400"}`}>{currentTab} module layout</span>
          </div>

          <div className="flex items-center gap-4">
            
            {/* Display suggestions when testing to show admin status bypass */}
            {session.user?.isAdmin && (
              <span className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-1 rounded border ${
                theme === "light" 
                  ? "bg-rose-50 text-rose-600 border-rose-200/50" 
                  : "bg-rose-950/30 text-rose-400 border-rose-500/10"
              }`}>
                <ShieldAlert className="w-3.5 h-3.5" /> Staff Mod Role
              </span>
            )}

            {/* Notification alert bell */}
            <button 
              onClick={() => {
                clearNotificationsBadge();
                alert("Security notifications and invitations logs processed. Notifications cleared successfully.");
              }}
              className={`relative p-2 rounded-xl transition-all cursor-pointer border ${
                theme === "light" 
                  ? "hover:bg-slate-200/60 border-slate-200 text-slate-700 hover:text-black" 
                  : "hover:bg-slate-900 border-slate-900 text-slate-400 hover:text-white"
              }`}
            >
              <Bell className="w-4 h-4" />
              {notificationsCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
              )}
            </button>
          </div>
        </header>

        {/* View render switch */}
        <div id="content-outlet" className="flex-1 flex flex-col overflow-hidden relative">
          
          <AnimatePresence mode="wait">
            <motion.div 
              key={currentTab}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.2 }}
              className="flex-1 flex flex-col overflow-hidden"
            >
              {currentTab === "feed" && (
                <FeedSection 
                  user={session.user} 
                  profile={session.profile} 
                  adminId={session.user.id}
                  onPostCreated={() => fetchNotifications()} 
                />
              )}

              {currentTab === "discovery" && (
                <DiscoverySection 
                  user={session.user} 
                  profile={session.profile} 
                  triggerNotificationRefresh={() => fetchNotifications()}
                />
              )}

              {currentTab === "friends" && (
                <FriendsSection 
                  user={session.user} 
                  onRefreshNotifications={() => fetchNotifications()}
                />
              )}

              {currentTab === "chats" && (
                <ChatSection 
                  user={session.user} 
                  profile={session.profile}
                  socket={socketInstance} 
                />
              )}

              {currentTab === "admin" && session.user?.isAdmin && (
                <AdminPanel user={session.user} />
              )}
            </motion.div>
          </AnimatePresence>

        </div>

      </main>

      {/* Profile Modification overlay Modal */}
      {isEditProfileOpen && (
        <ProfileEditModal 
          user={session.user} 
          profile={session.profile} 
          onClose={() => setIsEditProfileOpen(false)} 
          onSaveSuccess={handleProfileSaveSuccess}
        />
      )}

    </div>
  );
}
