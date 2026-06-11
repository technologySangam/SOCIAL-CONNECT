import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Users, UserCheck, ArrowDownLeft, ArrowUpRight, Slash, 
  Trash2, ShieldAlert, Check, X, RefreshCw, MapPin
} from "lucide-react";
import { apiCall } from "../utils";

interface FriendsSectionProps {
  user: any;
  onRefreshNotifications?: () => void;
}

export function FriendsSection({ user, onRefreshNotifications }: FriendsSectionProps) {
  const [friends, setFriends] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [outgoing, setOutgoing] = useState<any[]>([]);
  const [blocked, setBlocked] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchFriendEntities();
  }, [user]);

  const fetchFriendEntities = async () => {
    setLoading(true);
    setError("");
    try {
      // 1. Get friend requests
      const reqs = await apiCall(`/api/friends/requests?userId=${user.id}`);
      setIncoming(reqs.incoming);
      setOutgoing(reqs.outgoing);

      // 2. Load active friendships via discovery mock filter or direct friends active chats
      const activeChats = await apiCall(`/api/chat/active?activeUserId=${user.id}`);
      setFriends(activeChats);

    } catch (err: any) {
      setError("Failed to reload friend details.");
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (requestId: string, action: "accept" | "reject" | "cancel") => {
    try {
      await apiCall("/api/friends/action", "POST", {
        requestId,
        action,
        userId: user.id
      });
      fetchFriendEntities();
      if (onRefreshNotifications) onRefreshNotifications();
    } catch (e) {
      alert("Action failed coordinate checks.");
    }
  };

  const removeFriend = async (friendId: string) => {
    if (!confirm("Are you sure you want to remove this friend? You will lose chat availability.")) return;
    try {
      await apiCall(`/api/friends/${friendId}?activeUserId=${user.id}`, "DELETE");
      fetchFriendEntities();
    } catch (e) {
      alert("Unable to remove friendship link.");
    }
  };

  const blockUser = async (friendId: string) => {
    if (!confirm("Block this user? They will not be able to locate you in discovery or send messages.")) return;
    try {
      await apiCall("/api/friends/block", "POST", {
        blockerId: user.id,
        blockedId: friendId
      });
      fetchFriendEntities();
      alert("Profile added to blocklists.");
    } catch (e) {}
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-8 custom-scrollbar">
      
      {/* Title Header */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" /> Friendship Circle
          </h2>
          <p className="text-xs text-slate-400 mt-1">Manage approved friends, pending invitations, and safety rosters.</p>
        </div>
        <button 
          onClick={fetchFriendEntities}
          className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl hover:text-white transition-all border border-slate-800"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* 2 BOX COLUMN - INCOMING REQUESTS & OUTGOING REQUESTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* INCOMING PENDINGS */}
        <div className="bg-slate-900/35 border border-slate-900 rounded-2xl p-5 space-y-4">
          <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2 border-b border-slate-900 pb-2">
            <ArrowDownLeft className="w-4 h-4 text-emerald-400" /> Incoming Requests ({incoming.length})
          </h3>

          <div className="space-y-3 max-h-[250px] overflow-y-auto custom-scrollbar">
            {incoming.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-4 font-normal">No pending incoming requests to display.</p>
            ) : (
              incoming.map(req => (
                <div key={req.id} className="flex items-center justify-between p-3 bg-slate-950/80 rounded-xl border border-slate-900">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={req.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150"} alt="Avatar" className="w-9 h-9 rounded-full object-cover border border-slate-800" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{req.fullname}</p>
                      <p className="text-[10px] text-slate-500 truncate font-mono">@{req.username} • {req.city}</p>
                    </div>
                  </div>

                  <div className="flex gap-1.5 shrink-0">
                    <button 
                      onClick={() => handleAction(req.id, "accept")}
                      className="p-1 px-2.5 bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[10px] rounded hover:scale-105 active:scale-95 transition-all flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Approve
                    </button>
                    <button 
                      onClick={() => handleAction(req.id, "reject")}
                      className="p-1 px-2 text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded hover:bg-slate-800 hover:border-transparent transition-all"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* OUTGOING REQUESTS */}
        <div className="bg-slate-900/35 border border-slate-900 rounded-2xl p-5 space-y-4">
          <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2 border-b border-slate-900 pb-2">
            <ArrowUpRight className="w-4 h-4 text-cyan-400" /> Active Outgoing Sent ({outgoing.length})
          </h3>

          <div className="space-y-3 max-h-[250px] overflow-y-auto custom-scrollbar">
            {outgoing.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-4 font-normal">No pending outgoing invitations sent.</p>
            ) : (
              outgoing.map(req => (
                <div key={req.id} className="flex items-center justify-between p-3 bg-slate-950/80 rounded-xl border border-slate-900">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={req.photo} alt="Avatar" className="w-9 h-9 rounded-full object-cover border border-slate-850" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{req.fullname}</p>
                      <p className="text-[10px] text-slate-500 font-mono">@{req.username}</p>
                    </div>
                  </div>

                  <button 
                    onClick={() => handleAction(req.id, "cancel")}
                    className="p-1 px-2.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-950/30 hover:bg-rose-950/10 text-[10px] rounded transition-all font-semibold"
                  >
                    Cancel Sent
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* ACTIVE FRIENDS CIRCLE TILES */}
      <div className="space-y-4">
        <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-widest flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-cyan-400 animate-pulse" /> Approved Friendship roster ({friends.length})
        </h3>

        {friends.length === 0 ? (
          <div className="py-12 text-center text-slate-500 border border-dashed border-slate-900 rounded-2xl space-y-1">
            <p className="text-sm font-semibold">Offline or Unconnected</p>
            <p className="text-xs">Find people around your coordinates in the Discovery tab to make friends.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {friends.map(f => (
              <div key={f.chatId} className="bg-slate-900/30 border border-slate-900 p-4 rounded-2xl flex items-center justify-between gap-3 backdrop-blur-md">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative">
                    <img src={f.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150"} alt="photo" className="w-11 h-11 rounded-full object-cover border border-slate-800" />
                    <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-slate-900 rounded-full" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{f.fullname}</p>
                    <p className="text-[10px] text-slate-500 font-mono truncate">@{f.username}</p>
                  </div>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <button 
                    onClick={() => blockUser(f.friendId)}
                    className="p-1.5 bg-slate-950 hover:bg-rose-950/30 hover:text-rose-400 text-slate-500 border border-slate-900 hover:border-transparent rounded-lg transition-all"
                    title="Block User"
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </button>

                  <button 
                    onClick={() => removeFriend(f.friendId)}
                    className="p-1.5 bg-slate-950 hover:bg-slate-900 text-slate-500 hover:text-rose-400 border border-slate-905 rounded-lg transition-all"
                    title="Remove Friend link"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
