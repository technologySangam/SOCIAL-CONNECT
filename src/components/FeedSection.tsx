import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Heart, MessageCircle, Share2, AlertTriangle, Trash2, Send, 
  Image as ImageIcon, Globe, Users, Lock, CheckCircle, Flame, Rss
} from "lucide-react";
import { apiCall } from "../utils";

interface FeedSectionProps {
  user: any;
  profile: any;
  onPostCreated?: () => void;
  adminId?: string;
}

export function FeedSection({ user, profile, onPostCreated, adminId }: FeedSectionProps) {
  const [posts, setPosts] = useState<any[]>([]);
  const [content, setContent] = useState("");
  const [mediaType, setMediaType] = useState<"text" | "image">("text");
  const [mediaUrl, setMediaUrl] = useState("");
  const [visibility, setVisibility] = useState<"public" | "friends" | "private">("public");
  
  // Dialog Comments states
  const [activePostComments, setActivePostComments] = useState<string | null>(null); // postId
  const [commentsList, setCommentsList] = useState<any[]>([]);
  const [newCommentText, setNewCommentText] = useState("");
  
  // General State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [postSubmitting, setPostSubmitting] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  // Restore post creation draft from localStorage
  useEffect(() => {
    if (user?.id) {
      try {
        const saved = localStorage.getItem(`social_sphere_post_draft_${user.id}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.content) setContent(parsed.content);
          if (parsed.mediaType) setMediaType(parsed.mediaType);
          if (parsed.mediaUrl) setMediaUrl(parsed.mediaUrl);
          if (parsed.visibility) setVisibility(parsed.visibility);
        }
      } catch (e) {
        console.error("Failed to restore saved post draft:", e);
      }
      setDraftRestored(true);
    }
  }, [user?.id]);

  // Save draft dynamically to localStorage
  useEffect(() => {
    if (!user?.id || !draftRestored) return;

    if (content.trim() || mediaUrl || visibility !== "public" || mediaType !== "text") {
      localStorage.setItem(
        `social_sphere_post_draft_${user.id}`,
        JSON.stringify({ content, mediaType, mediaUrl, visibility })
      );
    } else {
      localStorage.removeItem(`social_sphere_post_draft_${user.id}`);
    }
  }, [content, mediaType, mediaUrl, visibility, user?.id, draftRestored]);

  useEffect(() => {
    fetchPosts();
  }, [user]);

  const fetchPosts = async () => {
    setLoading(true);
    try {
      const data = await apiCall(`/api/feed/posts?activeUserId=${user?.id}`);
      setPosts(data);
    } catch (e: any) {
      console.error("Fetch posts failed:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setPostSubmitting(true);
    setError("");

    try {
      await apiCall("/api/feed/posts", "POST", {
        userId: user.id,
        content: content.trim(),
        mediaType: mediaUrl ? "image" : "text",
        mediaUrl: mediaUrl || undefined,
        visibility
      });

      // Clear states & remove explicit stored backup draft
      setContent("");
      setMediaUrl("");
      setMediaType("text");
      if (user?.id) {
        localStorage.removeItem(`social_sphere_post_draft_${user.id}`);
      }
      fetchPosts();
      if (onPostCreated) onPostCreated();
    } catch (err: any) {
      setError(err.message || "Your post was rejected by community moderation filters.");
    } finally {
      setPostSubmitting(false);
    }
  };

  const handleLike = async (postId: string) => {
    try {
      const res = await apiCall(`/api/feed/posts/${postId}/like`, "POST", { userId: user.id });
      setPosts(posts.map(p => {
        if (p.id === postId) {
          return {
            ...p,
            isLiked: res.isLiked,
            likesCount: res.isLiked ? (p.likesCount || 0) + 1 : Math.max(0, (p.likesCount || 1) - 1)
          };
        }
        return p;
      }));
    } catch (e) {}
  };

  const handleOpenComments = async (postId: string) => {
    if (activePostComments === postId) {
      setActivePostComments(null);
      return;
    }
    setActivePostComments(postId);
    try {
      const data = await apiCall(`/api/feed/posts/${postId}/comments`);
      setCommentsList(data);
    } catch (e) {}
  };

  const handlePostComment = async (postId: string) => {
    if (!newCommentText.trim()) return;
    try {
      await apiCall(`/api/feed/posts/${postId}/comment`, "POST", {
        userId: user.id,
        comment: newCommentText.trim()
      });
      setNewCommentText("");
      // reload
      const data = await apiCall(`/api/feed/posts/${postId}/comments`);
      setCommentsList(data);
      // update post comment count
      setPosts(posts.map(p => {
        if (p.id === postId) {
          return { ...p, commentsCount: (p.commentsCount || 0) + 1 };
        }
        return p;
      }));
    } catch (err: any) {
      alert(err.message || "Failed to post comment.");
    }
  };

  const handleShare = async (postId: string) => {
    try {
      await apiCall(`/api/feed/posts/${postId}/share`, "POST", { userId: user.id });
      setPosts(posts.map(p => {
        if (p.id === postId) {
          return { ...p, sharesCount: (p.sharesCount || 0) + 1 };
        }
        return p;
      }));
      alert("Post link copied to clipboard! (Post shared)");
    } catch (e) {}
  };

  const handleReport = async (postId: string) => {
    const reason = prompt("Describe the violation (e.g. spam, hate speech, malware):");
    if (!reason || !reason.trim()) return;

    try {
      await apiCall("/api/reports", "POST", {
        reporterId: user.id,
        reportedPostId: postId,
        reason
      });
      alert("Flagged. Platform administrators will analyze this post and content shortly.");
    } catch (e) {}
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm("Remove this post permanently from the timeline?")) return;
    try {
      await apiCall(`/api/admin/posts/${postId}`, "DELETE", null, user.id);
      setPosts(posts.filter(p => p.id !== postId));
    } catch (err: any) {
      alert(err.message || "Unauthorized delete operation.");
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-6 custom-scrollbar">
      
      {/* Feed Title */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <RssIcon className="w-5 h-5 text-cyan-400" /> Community Timeline
          </h2>
          <p className="text-xs text-slate-400 mt-1">See what people nearby and around the world are up to.</p>
        </div>
      </div>

      {/* 1. CREATE POST DIALOG BOX */}
      <div className="bg-slate-900/40 border border-slate-900 rounded-2xl p-4 backdrop-blur-md">
        {error && (
          <div className="mb-4 p-3 bg-red-950/40 border border-red-500/20 text-red-200 text-xs rounded-xl font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleCreatePost} className="space-y-4">
          <div className="flex gap-3">
            <img 
              src={profile?.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250"} 
              alt="Me" 
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-slate-800"
            />
            <div className="flex-1">
              <textarea 
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder={`What is on your mind, ${user?.fullname?.split(" ")[0]}? Use #hashtags and emojis!`}
                className="w-full bg-transparent text-white text-sm placeholder-slate-600 focus:outline-none resize-none pt-2 min-h-[70px]"
              />
            </div>
          </div>

          {/* Optional Image Url Inputs */}
          {mediaType === "image" && (
            <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2 animate-fadeIn">
              <div className="flex justify-between items-center">
                <label className="text-[10px] text-slate-400 font-mono">MEDIA PHOTO IMAGE LINK (OR UPLOAD DIRECTLY)</label>
                <label className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono cursor-pointer transition-colors">
                  [ Or Upload Local Image ]
                  <input 
                    type="file" 
                    accept="image/*" 
                    className="hidden" 
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      try {
                        const reader = new FileReader();
                        reader.onloadend = async () => {
                          const base64 = reader.result as string;
                          try {
                            const res = await apiCall("/api/upload", "POST", {
                              fileData: base64,
                              fileName: file.name
                            });
                            setMediaUrl(res.url);
                          } catch (err: any) {
                            alert("Storage upload failed. Ensure Firebase features are accepted and active.");
                          }
                        };
                        reader.readAsDataURL(file);
                      } catch (e) {}
                    }}
                  />
                </label>
              </div>
              <div className="flex gap-2">
                <input 
                  type="url" 
                  value={mediaUrl}
                  onChange={e => setMediaUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/photo-... or Uploaded Firebase URL" 
                  className="flex-1 bg-slate-950 px-3 py-1.5 border border-slate-700/60 rounded text-xs text-white focus:outline-none focus:border-cyan-500 font-sans"
                />
                <button 
                  type="button" 
                  onClick={() => { setMediaType("text"); setMediaUrl(""); }}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded"
                >
                  Remove
                </button>
              </div>
              {mediaUrl && (
                <div className="mt-2 border border-slate-800 rounded-lg overflow-hidden max-h-36 flex justify-center bg-slate-950">
                  <img src={mediaUrl} alt="Preview" className="h-36 object-contain" />
                </div>
              )}
            </div>
          )}

          {/* Form Actions Footer */}
          <div className="flex flex-wrap items-center justify-between border-t border-slate-900/80 pt-3 gap-3">
            <div className="flex items-center gap-2">
              {/* Photo uploader flag helper */}
              <button 
                type="button"
                onClick={() => setMediaType("image")}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs rounded-xl border border-transparent transition-all ${
                  mediaType === "image" 
                    ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" 
                    : "text-slate-400 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <ImageIcon className="w-4 h-4" /> Share Image
              </button>

              {/* Visibility selection dropdown */}
              <div className="relative inline-block text-left">
                <select 
                  value={visibility}
                  onChange={e => setVisibility(e.target.value as any)}
                  className="bg-slate-950 border border-slate-800 text-slate-300 text-xs px-2.5 py-2 rounded-xl focus:outline-none focus:border-cyan-500 cursor-pointer flex items-center gap-1 font-semibold"
                >
                  <option value="public">🌐 Public Post</option>
                  <option value="friends">👥 Friends Only</option>
                  <option value="private">🔒 Private Me Only</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {(content.trim() || mediaUrl) && (
                <span className="text-[10px] text-emerald-400/80 font-mono flex items-center gap-1.5 animate-pulse shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Draft autosaved
                </span>
              )}
              <button 
                type="submit"
                disabled={postSubmitting || !content.trim()}
                className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-all disabled:opacity-40"
              >
                {postSubmitting ? "Scanning compliance..." : <><Send className="w-3.5 h-3.5" /> Broadcast</>}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* 2. TIMELINE LIST */}
      <div className="space-y-4">
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-slate-900/15 border border-slate-900/60 rounded-2xl p-5 space-y-4 backdrop-blur-sm animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-800/80" />
                    <div className="space-y-2">
                      <div className="h-3 w-28 bg-slate-800/80 rounded" />
                      <div className="h-2 w-16 bg-slate-800/50 rounded" />
                    </div>
                  </div>
                  <div className="h-4 w-12 bg-slate-800/40 rounded-full" />
                </div>
                <div className="space-y-2 pt-2">
                  <div className="h-3 bg-slate-800/60 rounded w-full" />
                  <div className="h-3 bg-slate-800/60 rounded w-11/12" />
                  <div className="h-3 bg-slate-800/60 rounded w-3/4" />
                </div>
                <div className="flex items-center gap-4 pt-4 border-t border-slate-900/40">
                  <div className="h-3.5 w-12 bg-slate-800/40 rounded" />
                  <div className="h-3.5 w-12 bg-slate-800/40 rounded" />
                  <div className="h-3.5 w-12 bg-slate-800/40 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="py-12 text-center text-slate-500 space-y-2 border border-dashed border-slate-900 rounded-2xl">
            <p className="text-sm font-semibold">Tumbleweeds drift by...</p>
            <p className="text-xs">No posts available to view in your network feed.</p>
          </div>
        ) : (
          posts.map(post => (
            <motion.div 
              key={post.id} 
              layout
              className="bg-slate-900/30 border border-slate-900 rounded-2xl p-5 space-y-4 backdrop-blur-sm relative"
            >
              {/* Header profile details of author */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <img 
                      src={post.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250"} 
                      alt="avatar" 
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-slate-800"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-bold text-white hover:underline cursor-pointer">{post.fullname}</span>
                      {post.isVerified && (
                        <CheckCircle className="w-3.5 h-3.5 text-cyan-400 fill-cyan-400/10" />
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                      <span>@{post.username}</span>
                      <span>•</span>
                      <span>{new Date(post.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 bg-slate-950 border border-slate-800 text-slate-400 text-[8px] rounded font-mono uppercase">
                    {post.visibility}
                  </span>
                  
                  {/* Delete Option to original Poster or Admins */}
                  {(post.userId === user.id || user.isAdmin) && (
                    <button 
                      onClick={() => handleDeletePost(post.id)}
                      className="p-1.5 hover:bg-rose-950/20 text-slate-500 hover:text-rose-400 rounded-lg transition-all"
                      title="Delete Post"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Central post textual content */}
              <div className="text-slate-300 text-xs font-sans ring-0 outline-none leading-relaxed select-text whitespace-pre-wrap">
                {post.content}
              </div>

              {/* Photo element if present */}
              {post.mediaUrl && (
                <div className="relative overflow-hidden rounded-xl border border-slate-850/60 max-h-[350px]">
                  <img 
                    src={post.mediaUrl} 
                    alt="shared post content" 
                    referrerPolicy="no-referrer"
                    className="w-full object-cover max-h-[350px] transition-transform hover:scale-[1.01] duration-500"
                  />
                </div>
              )}

              {/* Bottom interactions bar */}
              <div className="flex items-center justify-between border-t border-slate-900/60 pt-3.5 text-slate-400 text-xs">
                <button 
                  onClick={() => handleLike(post.id)}
                  className={`flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl hover:bg-rose-950/10 transition-all ${
                    post.isLiked ? "text-rose-500 font-bold bg-rose-500/5 border border-rose-500/10" : ""
                  }`}
                >
                  <Heart className={`w-4 h-4 ${post.isLiked ? "fill-current" : ""}`} />
                  <span>{post.likesCount || 0}</span>
                </button>

                <button 
                  onClick={() => handleOpenComments(post.id)}
                  className={`flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl hover:bg-cyan-950/10 transition-all ${
                    activePostComments === post.id ? "text-cyan-400" : ""
                  }`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{post.commentsCount || 0}</span>
                </button>

                <button 
                  onClick={() => handleShare(post.id)}
                  className="flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl hover:bg-purple-950/10 transition-all hover:text-purple-300"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button 
                  onClick={() => handleReport(post.id)}
                  className="flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl hover:bg-slate-950 transition-all hover:text-amber-500"
                >
                  <AlertTriangle className="w-4 h-4" />
                </button>
              </div>

              {/* Expand Comments Dialog Area */}
              <AnimatePresence>
                {activePostComments === post.id && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden bg-slate-950/60 rounded-xl p-3 border border-slate-900 space-y-3"
                  >
                    <h4 className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">Comments list</h4>
                    
                    {/* Add new comment */}
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        value={newCommentText}
                        onChange={e => setNewCommentText(e.target.value)}
                        placeholder="Say something nice..." 
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-white focus:outline-none focus:border-cyan-500"
                      />
                      <button 
                        onClick={() => handlePostComment(post.id)}
                        className="p-1 px-2.5 bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-[10px] rounded hover:scale-105 active:scale-95 transition-all flex items-center justify-center"
                      >
                        <Send className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="space-y-2 mt-2 max-h-[220px] overflow-y-auto custom-scrollbar">
                      {commentsList.length === 0 ? (
                        <p className="text-[10px] text-slate-500 text-center py-2">No comments have been shared yet. Be the first!</p>
                      ) : (
                        commentsList.map(c => (
                          <div key={c.id} className="flex gap-2.5 p-2 bg-slate-900/60 rounded border border-slate-900/40">
                            <img src={c.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150"} alt="Avatar" className="w-6 h-6 rounded-full object-cover" />
                            <div className="min-w-0">
                              <span className="text-[10px] font-bold text-white h-auto leading-none hover:underline cursor-pointer inline-block mr-1">{c.fullname}</span>
                              <span className="text-[8px] text-slate-500 font-mono">{new Date(c.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                              <p className="text-[10px] text-slate-300 leading-normal mt-0.5">{c.comment}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

            </motion.div>
          ))
        )}
      </div>

    </div>
  );
}

// Icons
function RssIcon(props: React.SVGProps<SVGSVGElement>) {
  return <Rss {...(props as any)} />;
}
