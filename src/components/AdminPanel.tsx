import React, { useState, useEffect } from "react";
import { 
  ShieldAlert, ShieldCheck, Activity, Users, Rss, MessageCircle, 
  UserX, CheckCircle, Ban, Eye, Trash2, Check, RefreshCw
} from "lucide-react";
import { apiCall } from "../utils";

interface AdminPanelProps {
  user: any;
}

export function AdminPanel({ user }: AdminPanelProps) {
  const [stats, setStats] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [reportsList, setReportsList] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"dashboard" | "users" | "reports">("dashboard");

  useEffect(() => {
    fetchAdminMetrics();
  }, [user]);

  const fetchAdminMetrics = async () => {
    setLoading(true);
    setError("");
    try {
      const dbStats = await apiCall("/api/admin/dashboard", "GET", null, user.id);
      setStats(dbStats);

      const uList = await apiCall("/api/admin/users", "GET", null, user.id);
      setUsersList(uList);

      const rList = await apiCall("/api/admin/reports", "GET", null, user.id);
      setReportsList(rList);
    } catch (err: any) {
      setError(err.message || "Failed to authenticate administrator credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleUserAction = async (targetUserId: string, action: "ban" | "unban" | "suspend" | "verify" | "promote") => {
    try {
      await apiCall(`/api/admin/users/${targetUserId}/action`, "POST", { action }, user.id);
      fetchAdminMetrics();
    } catch (e) {
      alert("Action failing safety check.");
    }
  };

  const handleResolveReport = async (reportId: string) => {
    try {
      await apiCall(`/api/admin/reports/${reportId}/resolve`, "POST", null, user.id);
      fetchAdminMetrics();
    } catch (e) {}
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm("Flag this post as offensive and delete it from all databases?")) return;
    try {
      await apiCall(`/api/admin/posts/${postId}`, "DELETE", null, user.id);
      fetchAdminMetrics();
    } catch (e) {}
  };

  if (error) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center py-20 bg-slate-950 p-6">
        <ShieldAlert className="w-12 h-12 text-rose-500 mb-2.5 animate-pulse" />
        <h3 className="text-sm font-black text-white uppercase font-mono tracking-widest">{error}</h3>
        <p className="text-xs text-slate-500 mt-2">Only accounts mapped with Admin authorization tags can inspect community panel logs.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-6 custom-scrollbar">
      
      {/* Admin Title bar */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-900 pb-4 gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-rose-500" /> Platform Administration
          </h2>
          <p className="text-xs text-slate-400 mt-1">Audit communities, adjust flag settings, and operate safety bans.</p>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setActiveTab("dashboard")}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all ${
              activeTab === "dashboard" 
                ? "bg-rose-500/10 border-rose-500/30 text-rose-400" 
                : "border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            Metrics
          </button>
          <button 
            onClick={() => setActiveTab("users")}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all ${
              activeTab === "users" 
                ? "bg-rose-500/10 border-rose-500/30 text-rose-400" 
                : "border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            Profiles Database
          </button>
          <button 
            onClick={() => setActiveTab("reports")}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all ${
              activeTab === "reports" 
                ? "bg-rose-500/10 border-rose-500/30 text-rose-400" 
                : "border-slate-800 text-slate-400 hover:text-white"
            }`}
          >
            Flags & Reports
          </button>

          <button 
            onClick={fetchAdminMetrics}
            className="p-2 bg-slate-900 border border-slate-800 text-slate-350 rounded-xl hover:text-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* TABS CONTENT PREVIEW */}

      {/*Tab A. DASHBOARD STATS */}
      {activeTab === "dashboard" && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            
            <div className="p-4 bg-slate-900/30 border border-slate-900 rounded-xl space-y-1 backdrop-blur-md">
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block">Total Members</span>
              <p className="text-2xl font-black text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-cyan-400" /> {stats.totalUsers || 0}
              </p>
            </div>

            <div className="p-4 bg-slate-900/30 border border-slate-900 rounded-xl space-y-1 backdrop-blur-md">
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block">Safety Verified</span>
              <p className="text-2xl font-black text-white flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-400" /> {usersList.filter(u => u.isVerified).length || 0}
              </p>
            </div>

            <div className="p-4 bg-slate-900/30 border border-slate-900 rounded-xl space-y-1 backdrop-blur-md">
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block">Banned Accounts</span>
              <p className="text-2xl font-black text-rose-400 flex items-center gap-2">
                <UserX className="w-5 h-5" /> {usersList.filter(u => u.isBanned).length || 0}
              </p>
            </div>

            <div className="p-4 bg-slate-900/30 border border-slate-900 rounded-xl space-y-1 backdrop-blur-md">
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block">Timelines Posts</span>
              <p className="text-2xl font-black text-white flex items-center gap-2">
                <Rss className="w-5 h-5 text-purple-400" /> {stats.postsCount || 0}
              </p>
            </div>

          </div>

          {/* Quick instructions panel */}
          <div className="p-5 bg-rose-950/20 border border-rose-500/10 rounded-2xl flex items-start gap-4 text-xs font-sans text-slate-300">
            <ShieldAlert className="w-6 h-6 text-rose-500 shrink-0 mt-0.5 animate-pulse" />
            <div className="space-y-1">
              <h4 className="font-bold text-rose-400 uppercase font-mono text-[10px]">Security Guidelines Instruction</h4>
              <p>As a moderator, you can bypass normal geographic limitations during nearby audits. You can ban malicious posters, manually approve Verified Blue Badges, and review safety reports created by participants flag actions.</p>
            </div>
          </div>
        </div>
      )}

      {/* Tab B. USERS DIRECTORY MANAGEMENT LIST */}
      {activeTab === "users" && (
        <div className="bg-slate-900/35 border border-slate-900 rounded-2xl overflow-hidden backdrop-blur-md">
          <div className="p-4 border-b border-slate-900 font-mono font-bold text-slate-350 text-xs">
            MEMBERS DIRECTORY AUDITING INDEX ({usersList.length})
          </div>

          <div className="divide-y divide-slate-900 max-h-[450px] overflow-y-auto custom-scrollbar">
            {usersList.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Profiles register is empty.</p>
            ) : (
              usersList.map(u => (
                <div key={u.id} className="p-3.5 flex items-center justify-between gap-4 text-xs hover:bg-slate-950/40">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={u.photo || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150"} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-slate-800 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="font-bold text-white truncate">{u.fullname}</span>
                        {u.isVerified && <CheckCircle className="w-3.5 h-3.5 text-cyan-400 fill-cyan-400/10 shrink-0" />}
                        {u.isAdmin && <span className="px-1 py-0.2 bg-rose-500/10 text-[7px] text-rose-400 rounded shrink-0">Admin</span>}
                      </div>
                      <p className="text-[10px] text-slate-500 font-mono">@{u.username} • {u.email} • {u.city}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 shrink-0 justify-end">
                    
                    {/* Verify Badge action */}
                    {!u.isVerified && (
                      <button 
                        onClick={() => handleUserAction(u.id, "verify")}
                        className="py-1 px-2.5 bg-cyan-400/15 border border-cyan-500/20 text-cyan-400 text-[9px] rounded-lg font-bold"
                      >
                        Grant Badge
                      </button>
                    )}

                    {/* Suspend or Ban toggle actions */}
                    {u.isBanned ? (
                      <button 
                        onClick={() => handleUserAction(u.id, "unban")}
                        className="py-1 px-2 text-[9px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/10 rounded-lg"
                      >
                        Pardon Account
                      </button>
                    ) : (
                      <div className="flex gap-1">
                        <button 
                          onClick={() => handleUserAction(u.id, "ban")}
                          className="py-1 px-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[9px] rounded-lg"
                        >
                          Ban profile
                        </button>
                        <button 
                          onClick={() => handleUserAction(u.id, "suspend")}
                          disabled={u.isSuspended}
                          className="py-1 px-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-[9px] rounded-lg disabled:opacity-40"
                        >
                          {u.isSuspended ? "Suspended" : "Suspend"}
                        </button>
                      </div>
                    )}

                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab C. SAFETY FLAG AUDIT REPORTS LIST */}
      {activeTab === "reports" && (
        <div className="bg-slate-900/35 border border-slate-900 rounded-2xl overflow-hidden backdrop-blur-md">
          <div className="p-4 border-b border-slate-900 font-mono font-bold text-slate-350 text-xs">
            SECURITY REPORT TICKETS LIST ({reportsList.length})
          </div>

          <div className="divide-y divide-slate-900 max-h-[450px] overflow-y-auto custom-scrollbar">
            {reportsList.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Security indexes are clean. No complaints logged.</p>
            ) : (
              reportsList.map(r => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[8px] font-mono font-bold uppercase ${
                        r.status === "pending" ? "bg-amber-500/20 text-amber-405 text-amber-400" : "bg-emerald-500/10 text-emerald-400"
                      }`}>
                        {r.status}
                      </span>
                      <span className="text-slate-500 text-[10px] font-mono">{new Date(r.createdAt).toLocaleString()}</span>
                    </div>

                    <p className="text-white"><strong className="text-slate-400">Reporter:</strong> {r.reporterName}</p>
                    <p className="text-white"><strong className="text-slate-400">Target Object:</strong> {r.targetDetails}</p>
                    <p className="text-slate-350 italic bg-slate-950 p-2.5 rounded border border-slate-900">
                      "{r.reason}"
                    </p>
                  </div>

                  {r.status === "pending" && (
                    <div className="flex gap-1.5 shrink-0 sm:self-center">
                      <button 
                        onClick={() => handleResolveReport(r.id)}
                        className="p-1 px-2 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[10px] rounded flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" /> Resolve Ticket
                      </button>

                      {r.reportedPostId && (
                        <button 
                          onClick={() => handleDeletePost(r.reportedPostId)}
                          className="p-1 px-2 bg-rose-500 hover:bg-rose-400 text-white font-semibold text-[10px] rounded flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Purge Content
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

    </div>
  );
}
