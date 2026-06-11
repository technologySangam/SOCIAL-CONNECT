import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  MessageSquare, Users, Send, ImageIcon, Smile, Clock, Eye, 
  Trash2, Edit3, UserPlus, ShieldAlert, Sparkles, Plus, Info, RefreshCw,
  Search, X
} from "lucide-react";
import { apiCall } from "../utils";
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  getDocs, 
  doc, 
  setDoc, 
  writeBatch 
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";

interface ChatSectionProps {
  user: any;
  profile: any;
  socket: any; // client ws socket instance
}

export function ChatSection({ user, profile, socket }: ChatSectionProps) {
  const [channels, setChannels] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  
  // Selected Room
  const [activeRoom, setActiveRoom] = useState<{ type: "private" | "group"; id: string; targetName: string; targetPhoto: string } | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  
  // Input fields
  const [text, setText] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [showAttach, setShowAttach] = useState(false);
  
  // Typing Statuses
  const [isTyping, setIsTyping] = useState(false);
  const [remoteTyping, setRemoteTyping] = useState<Record<string, boolean>>({}); // userId -> boolean

  // Group creation modal
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [groupAvatar, setGroupAvatar] = useState("");
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);

  // Editing Message
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  // Messaging Thread Filter
  const [msgSearchQuery, setMsgSearchQuery] = useState("");
  const [messagesLoading, setMessagesLoading] = useState(false);

  const messageEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<any>(null);

  // Clear msgSearchQuery on conversational thread change
  useEffect(() => {
    setMsgSearchQuery("");
  }, [activeRoom?.id]);

  useEffect(() => {
    fetchActiveDialogs();
    
    // Bind WebSocket listener for real-time live events!
    const wsListener = (packet: any) => {
      const { type, data } = packet;

      if (type === "new_message") {
        // If message is in the currently active chat
        if (activeRoom && activeRoom.type === "private" && data.chatId === activeRoom.id) {
          setMessages(prev => {
            // Guard against duplicates
            if (prev.some(m => m.id === data.id)) return prev;
            return [...prev, data];
          });
          // Send back read receipt via socket!
          socket.emit("message_seen", { messageId: data.id, chatId: activeRoom.id, senderIdReceipt: data.senderId });
          
          // Mark seen in Firestore
          markMessagesAsSeen(activeRoom.id);
        } else {
          // Play notification chime or update rooms list unread counts!
          fetchActiveDialogs();
        }
      }

      if (type === "new_group_message") {
        if (activeRoom && activeRoom.type === "group" && data.groupId === activeRoom.id) {
          setMessages(prev => {
            if (prev.some(m => m.id === data.id)) return prev;
            return [...prev, data];
          });
        } else {
          fetchActiveDialogs();
        }
      }

      if (type === "typing") {
        const { senderId, isTyping: typingStat } = data;
        setRemoteTyping(prev => ({ ...prev, [senderId]: typingStat }));
      }

      if (type === "group_typing") {
        const { groupId, senderId, isTyping: typingStat } = data;
        if (activeRoom && activeRoom.type === "group" && activeRoom.id === groupId) {
          setRemoteTyping(prev => ({ ...prev, [senderId]: typingStat }));
        }
      }

      if (type === "message_edited") {
        if (activeRoom && activeRoom.id === data.chatId) {
          setMessages(prev => prev.map(m => m.id === data.id ? data : m));
        }
      }

      if (type === "message_deleted") {
        if (activeRoom && activeRoom.id === data.chatId) {
          setMessages(prev => prev.filter(m => m.id !== data.messageId));
        }
      }
    };

    if (socket) {
      socket.addListener(wsListener);
    }

    return () => {
      if (socket) {
        socket.removeListener(wsListener);
      }
    };
  }, [activeRoom, socket]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, remoteTyping]);

  const markMessagesAsSeen = async (chatId: string) => {
    try {
      const q = query(
        collection(db, "messages"),
        where("chatId", "==", chatId),
        where("isSeen", "==", false)
      );
      const snap = await getDocs(q);
      const batch = writeBatch(db);
      let updatedCount = 0;

      snap.forEach(docSnap => {
        const mData = docSnap.data();
        if (mData.senderId !== user.id) {
          batch.update(doc(db, "messages", docSnap.id), {
            isSeen: true,
            isRead: true
          });
          updatedCount++;
        }
      });

      if (updatedCount > 0) {
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `messages`);
    }
  };

  // Firestore real-time subscription for private messages seen/sent sync
  useEffect(() => {
    if (!activeRoom || activeRoom.type !== "private" || !user?.id) return;

    const q = query(
      collection(db, "messages"),
      where("chatId", "==", activeRoom.id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const firestoreMsgs: any[] = [];
      snapshot.forEach(docSnap => {
        firestoreMsgs.push(docSnap.data());
      });

      // Sort by createdAt
      firestoreMsgs.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      if (firestoreMsgs.length > 0) {
        setMessages(prev => {
          // Merge Firestore records into current local messages list to ensure we don't drop any server messages
          const merged = [...prev];
          firestoreMsgs.forEach(fm => {
            const idx = merged.findIndex(m => m.id === fm.id);
            if (idx !== -1) {
              // Update existing message fields
              merged[idx] = { ...merged[idx], ...fm };
            } else {
              merged.push(fm);
            }
          });
          return merged.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        });

        // If any incoming message from the opponent is unread (not seen), mark as seen in Firestore
        const hasUnread = firestoreMsgs.some(m => m.senderId !== user.id && !m.isSeen);
        if (hasUnread) {
          markMessagesAsSeen(activeRoom.id);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `messages`);
    });

    return () => {
      unsubscribe();
    };
  }, [activeRoom?.id, user?.id]);

  const fetchActiveDialogs = async () => {
    try {
      const pChats = await apiCall(`/api/chat/active?activeUserId=${user.id}`);
      setChannels(pChats);

      const grps = await apiCall(`/api/groups?activeUserId=${user.id}`);
      setGroups(grps);
    } catch (e) {}
  };

  const selectRoom = async (room: typeof activeRoom) => {
    setActiveRoom(room);
    setMessages([]);
    setRemoteTyping({});
    if (!room) return;

    setMessagesLoading(true);
    try {
      if (room.type === "private") {
        const msgs = await apiCall(`/api/chat/messages/${room.id}?activeUserId=${user.id}`);
        setMessages(msgs);
        
        // Mark last message seen immediately
        if (msgs.length > 0) {
          const lastM = msgs[msgs.length - 1];
          if (lastM.senderId !== user.id) {
            socket.emit("message_seen", { messageId: lastM.id, chatId: room.id, senderIdReceipt: lastM.senderId });
          }
        }

        // Mark all unread messages as seen in Firestore
        await markMessagesAsSeen(room.id);
      } else {
        const msgs = await apiCall(`/api/groups/${room.id}/messages`);
        setMessages(msgs);
      }
      
      // Reset sidebar unread indicator immediately
      fetchActiveDialogs();
    } catch (e) {
      console.error(e);
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !mediaUrl) return;
    if (!activeRoom) return;

    try {
      if (activeRoom.type === "private") {
        const res = await apiCall("/api/chat/messages", "POST", {
          chatId: activeRoom.id,
          senderId: user.id,
          content: text.trim(),
          mediaType: mediaUrl ? "image" : "text",
          mediaUrl: mediaUrl || undefined
        });

        // Save in Firestore to track 'Seen' status (read receipt)
        if (res.message && res.message.id) {
          try {
            await setDoc(doc(db, "messages", res.message.id), {
              id: res.message.id,
              chatId: activeRoom.id,
              senderId: user.id,
              content: text.trim(),
              mediaType: mediaUrl ? "image" : "text",
              mediaUrl: mediaUrl || "",
              isRead: false,
              isSeen: false,
              createdAt: res.message.createdAt || new Date().toISOString()
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `messages/${res.message.id}`);
          }
        }

        setMessages(prev => {
          if (prev.some(m => m.id === res.message.id)) return prev;
          return [...prev, res.message];
        });
      } else {
        const res = await apiCall(`/api/groups/${activeRoom.id}/messages`, "POST", {
          senderId: user.id,
          content: text.trim(),
          mediaType: mediaUrl ? "image" : "text",
          mediaUrl: mediaUrl || undefined
        });

        // Add formatted local message
        setMessages(prev => [...prev, {
          ...res.message,
          fullname: user.fullname,
          photo: profile?.photo || ""
        }]);
      }

      setText("");
      setMediaUrl("");
      setShowAttach(false);
      handleTyping(false);
      fetchActiveDialogs();
    } catch (err: any) {
      alert(err.message || "Message was rejected by safety filtering policies.");
    }
  };

  const handleTyping = (typingState: boolean) => {
    if (!activeRoom) return;
    setIsTyping(typingState);
    if (activeRoom.type === "private") {
      socket.emit("typing", { recipientId: activeRoom.id.replace("chat-", "").replace(user.id, "").replace("-", ""), isTyping: typingState });
    } else {
      socket.emit("group_typing", { groupId: activeRoom.id, isTyping: typingState });
    }
  };

  const onInputChange = (val: string) => {
    setText(val);
    if (!isTyping) {
      handleTyping(true);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    
    typingTimerRef.current = setTimeout(() => {
      handleTyping(false);
    }, 1500);
  };

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;

    try {
      await apiCall("/api/groups", "POST", {
        name: groupName.trim(),
        description: groupDesc.trim() || undefined,
        avatar: groupAvatar.trim() || undefined,
        creatorId: user.id,
        friendIds: inviteFriendIds
      });

      setGroupName("");
      setGroupDesc("");
      setGroupAvatar("");
      setInviteFriendIds([]);
      setShowCreateGroup(false);
      fetchActiveDialogs();
    } catch (e) {
      alert("Verification filter blocked group creation.");
    }
  };

  const handleEditMessage = async (msgId: string) => {
    const freshVal = prompt("Edit message:", editingText);
    if (!freshVal || !freshVal.trim()) return;

    try {
      const res = await apiCall(`/api/chat/messages/${msgId}`, "PUT", {
        content: freshVal.trim(),
        userId: user.id
      });
      setMessages(messages.map(m => m.id === msgId ? res.message : m));
    } catch (e){}
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!confirm("Delete this message for everyone?")) return;
    try {
      await apiCall(`/api/chat/messages/${msgId}?userId=${user.id}`, "DELETE");
      setMessages(messages.filter(m => m.id !== msgId));
    } catch (e){}
  };

  const scrollToBottom = () => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Helper formatting typing string
  const getTypingString = () => {
    const list = Object.entries(remoteTyping).filter(([id, typing]) => typing && id !== user.id);
    if (list.length === 0) return "";
    if (list.length === 1) return "Someone is typing...";
    return "Multiple people are typing...";
  };

  const filteredMessages = messages.filter(m => {
    if (!msgSearchQuery.trim()) return true;
    return m.content?.toLowerCase().includes(msgSearchQuery.toLowerCase());
  });

  return (
    <div className="flex-1 flex overflow-hidden bg-slate-900/10 backdrop-blur-md">
      
      {/* LEFT CHATS SELECTOR LIST COLUMN */}
      <div className="w-full md:w-80 border-r border-slate-900 flex flex-col justify-between shrink-0 h-full">
        
        {/* Chats Category tabs */}
        <div className="p-4 border-b border-slate-900 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white tracking-tight uppercase font-mono">My Rooms</h2>
            
            {/* Create group button */}
            <button 
              onClick={() => { setShowCreateGroup(true); fetchActiveDialogs(); }}
              className="p-1 px-2.5 bg-cyan-400/15 text-cyan-400 hover:bg-cyan-400 hover:text-black text-[10px] font-bold rounded-lg transition-all flex items-center gap-1 border border-cyan-500/10"
            >
              <Plus className="w-3 h-3" /> New Group
            </button>
          </div>
        </div>

        {/* Channels stream */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
          
          {/* Group Chats listing */}
          {groups.length > 0 && (
            <div className="space-y-1 pb-4">
              <span className="text-[9px] font-bold font-mono text-slate-500 uppercase px-2 tracking-widest block">Group Hubs</span>
              {groups.map(g => (
                <button 
                  key={g.id}
                  onClick={() => selectRoom({ type: "group", id: g.id, targetName: g.name, targetPhoto: g.avatar })}
                  className={`w-full text-left p-3 rounded-xl flex items-center gap-3 transition-all ${
                    activeRoom?.id === g.id 
                      ? "bg-slate-905 border border-slate-700/40 bg-slate-900/60" 
                      : "hover:bg-slate-900/20"
                  }`}
                >
                  <img src={g.avatar} alt="grp" className="w-9 h-9 rounded-xl object-cover border border-slate-800" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate">{g.name}</p>
                    <p className="text-[10px] text-slate-500 truncate font-sans">{g.membersCount} members active</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* 1:1 Friends Chat listing */}
          <span className="text-[9px] font-bold font-mono text-slate-500 uppercase px-2 tracking-widest block pt-2">Direct Chats</span>
          {channels.length === 0 ? (
            <p className="text-[10px] text-slate-600 text-center py-6">Approval friendships will appear here to start chats.</p>
          ) : (
            channels.map(chan => (
              <button 
                key={chan.chatId}
                onClick={() => selectRoom({ type: "private", id: chan.chatId, targetName: chan.fullname, targetPhoto: chan.photo })}
                className={`w-full text-left p-3 rounded-xl flex items-center justify-between gap-3 transition-all ${
                  activeRoom?.id === chan.chatId 
                    ? "bg-slate-905 border border-slate-700/40 bg-slate-900/70 shadow" 
                    : "hover:bg-slate-900/20"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative">
                    <img src={chan.photo} alt="Avatar" className="w-10 h-10 rounded-full object-cover border border-slate-850" />
                    <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-slate-900 rounded-full animate-pulse" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{chan.fullname}</p>
                    <p className="text-[10px] text-slate-500 truncate font-sans mt-0.5">{chan.lastMessage}</p>
                  </div>
                </div>

                {/* Unread dot alerts */}
                {chan.unreadCount > 0 && (
                  <span className="bg-cyan-500 text-black text-[9px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center font-mono shrink-0">
                    {chan.unreadCount}
                  </span>
                )}
              </button>
            ))
          )}
        </div>

      </div>

      {/* RIGHT MESSAGE CHAT WINDOW AREA */}
      <div className="flex-1 flex flex-col justify-between h-full bg-slate-950/20">
        
        {activeRoom ? (
          <>
            {/* Conversations Header info bar */}
            <div className="p-4 border-b border-slate-900 flex items-center justify-between bg-slate-950/40 backdrop-blur-sm">
              <div className="flex items-center gap-3 min-w-0">
                <img src={activeRoom.targetPhoto} alt="av" className="w-9 h-9 rounded-full object-cover border border-slate-800" />
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-white truncate">{activeRoom.targetName}</h3>
                  <span className="text-[9px] text-cyan-400 font-mono flex items-center gap-1 capitalize">
                    <Clock className="w-3 h-3 text-cyan-400" /> {activeRoom.type} Session chat
                  </span>
                </div>
              </div>

              {/* Thread Search Box & Advanced info */}
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 w-3 h-3 text-slate-500" />
                  <input
                    type="text"
                    value={msgSearchQuery}
                    onChange={(e) => setMsgSearchQuery(e.target.value)}
                    placeholder="Search in chat..."
                    className="w-32 sm:w-44 pl-8 pr-7 py-1.5 bg-slate-950/85 border border-slate-900 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-all font-sans"
                  />
                  {msgSearchQuery && (
                    <button
                      onClick={() => setMsgSearchQuery("")}
                      className="absolute right-2 top-2 text-slate-505 hover:text-white transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button 
                  onClick={() => alert(`Group/Private Room details: ID ${activeRoom.id}. Verified security protocol applied.`)}
                  className="p-1.5 hover:bg-slate-900 text-slate-500 hover:text-white rounded-lg transition-all shrink-0 cursor-pointer"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* MESSAGES FLOW STREAM SCREEN */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
              {messagesLoading ? (
                <div className="space-y-4 animate-pulse">
                  {/* Opponent Bubble */}
                  <div className="flex gap-3 max-w-[70%] text-left">
                    <div className="w-8 h-8 rounded-full bg-slate-800 shrink-0" />
                    <div className="space-y-1.5 pt-1">
                      <div className="h-2 w-16 bg-slate-800 rounded" />
                      <div className="p-3 bg-slate-900/40 rounded-2xl rounded-tl-none space-y-1 border border-slate-900/60">
                        <div className="h-2.5 w-44 bg-slate-800/80 rounded" />
                        <div className="h-2.5 w-28 bg-slate-800/80 rounded" />
                      </div>
                    </div>
                  </div>
                  {/* Mine Bubble */}
                  <div className="flex gap-3 max-w-[70%] ml-auto justify-end text-right">
                    <div className="space-y-1.5 pt-1">
                      <div className="h-2 w-12 bg-slate-800/60 rounded ml-auto" />
                      <div className="p-3 bg-cyan-950/20 rounded-2xl rounded-tr-none border border-cyan-800/20 space-y-1">
                        <div className="h-2.5 w-36 bg-slate-800/80 rounded" />
                        <div className="h-2.5 w-20 bg-slate-800/80 rounded ml-auto" />
                      </div>
                    </div>
                  </div>
                  {/* Opponent Bubble */}
                  <div className="flex gap-3 max-w-[70%] text-left">
                    <div className="w-8 h-8 rounded-full bg-slate-800 shrink-0" />
                    <div className="space-y-1.5 pt-1">
                      <div className="h-2 w-24 bg-slate-800 rounded" />
                      <div className="p-3 bg-slate-900/40 rounded-2xl rounded-tl-none space-y-1 border border-slate-900/60">
                        <div className="h-2.5 w-52 bg-slate-800/80 rounded" />
                      </div>
                    </div>
                  </div>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-20 text-center text-slate-600 space-y-1">
                  <MessageSquare className="w-8 h-8 mx-auto opacity-30 text-slate-400" />
                  <p className="text-xs font-semibold">Instant Encrypted Tunnel Established</p>
                  <p className="text-[10px]">Your messages are direct, secure, and monitored for community safety guidelines compliance.</p>
                </div>
              ) : filteredMessages.length === 0 ? (
                <div className="py-20 text-center text-slate-600 space-y-2">
                  <Search className="w-8 h-8 mx-auto opacity-30 text-slate-400 animate-pulse" />
                  <p className="text-xs font-semibold font-mono">No matching messages found</p>
                  <p className="text-[10px] text-slate-505">Could not find any messages containing "{msgSearchQuery}" in this thread.</p>
                  <button 
                    onClick={() => setMsgSearchQuery("")}
                    className="mt-2 px-3 py-1 bg-slate-900 hover:bg-slate-800 text-[10px] font-bold text-cyan-400 rounded-lg border border-slate-800 cursor-pointer font-sans"
                  >
                    Clear Filter
                  </button>
                </div>
              ) : (
                filteredMessages.map(m => {
                  const isMine = m.senderId === user.id;
                  return (
                    <div 
                      key={m.id} 
                      className={`flex gap-3 max-w-[85%] ${
                        isMine ? "ml-auto flex-row-reverse" : ""
                      }`}
                    >
                      {/* Avatar for group chats */}
                      {activeRoom.type === "group" && !isMine && (
                        <img 
                          src={m.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150"} 
                          alt="Av" 
                          className="w-7 h-7 rounded-full object-cover self-end"
                        />
                      )}

                      <div className="space-y-1">
                        {/* Sender details for group chats */}
                        {activeRoom.type === "group" && !isMine && (
                          <span className="text-[9px] font-bold text-slate-500 font-mono tracking-wide px-1">@{m.username}</span>
                        )}

                        <div className={`p-3 rounded-2xl relative group/msg ${
                          isMine 
                            ? "bg-gradient-to-br from-cyan-600/80 to-cyan-700/80 text-white rounded-tr-none border border-cyan-500/10" 
                            : "bg-slate-900 text-slate-300 rounded-tl-none border border-slate-900"
                        }`}>
                          
                          {/* Photo message aspect */}
                          {m.mediaType === "image" && m.mediaUrl && (
                            <img src={m.mediaUrl} alt="media attachment" className="rounded-lg mb-2 max-h-48 object-cover cursor-pointer hover:opacity-90 border border-slate-800" />
                          )}

                          <p className="text-xs leading-relaxed select-all selection:bg-black font-sans">{m.content}</p>
                          
                          <div className="flex items-center justify-between mt-1.5 gap-2">
                            {isMine && activeRoom.type === "private" && (
                              <span className="text-[8px] font-mono text-cyan-200/80 flex items-center gap-0.5">
                                {m.isSeen || m.isRead ? (
                                  <>
                                    <Eye className="w-2.5 h-2.5 text-cyan-300 shrink-0" />
                                    <span>Seen</span>
                                  </>
                                ) : (
                                  <span className="text-slate-400">Sent</span>
                                )}
                              </span>
                            )}
                            <span className="text-[8px] text-slate-300/80 font-mono ml-auto">
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          {/* Message Operations (Edit/delete only if mine) */}
                          {isMine && (
                            <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-12 hidden group-hover/msg:flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 shadow">
                              <button onClick={() => { setEditingText(m.content); handleEditMessage(m.id); }} className="p-1 hover:text-cyan-400 text-slate-400 rounded transition-all">
                                <Edit3 className="w-3 h-3" />
                              </button>
                              <button onClick={() => handleDeleteMessage(m.id)} className="p-1 hover:text-rose-400 text-slate-400 rounded transition-all">
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  );
                })
              )}

              {/* Typing indicator alerts */}
              {getTypingString() && (
                <div className="text-[10px] text-cyan-400 font-mono animate-pulse pl-1">
                  {getTypingString()}
                </div>
              )}

              <div ref={messageEndRef} />
            </div>

            {/* SEND MESSAGE FIELD */}
            <div className="p-3 bg-slate-950/40 backdrop-blur-md border-t border-slate-900 space-y-2">
              
              {/* Optional attachment box */}
              {showAttach && (
                <div className="p-2.5 bg-slate-950 border border-slate-850 rounded-xl space-y-1.5 animate-fadeIn">
                  <label className="text-[9px] text-slate-400 font-mono">ATTACH SHARABLE PHOTO LINK</label>
                  <div className="flex gap-2">
                    <input 
                      type="url" 
                      value={mediaUrl}
                      onChange={e => setMediaUrl(e.target.value)}
                      placeholder="https://images.unsplash.com/photo-..." 
                      className="flex-1 bg-slate-900 border border-slate-800 rounded px-2.5 py-1 text-xs text-white placeholder-slate-700 font-mono"
                    />
                    <button onClick={() => setShowAttach(false)} className="bg-slate-800 text-slate-400 hover:text-white rounded p-1 px-2 text-xs">Close</button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex gap-2 items-center">
                <button 
                  type="button" 
                  onClick={() => setShowAttach(!showAttach)}
                  className={`p-2.5 rounded-xl border transition-all shrink-0 ${
                    showAttach || mediaUrl 
                      ? "bg-cyan-500/15 border-cyan-500/20 text-cyan-400" 
                      : "bg-slate-950 border-slate-900 hover:bg-slate-900 text-slate-400"
                  }`}
                  title="Attach Photo"
                >
                  <ImageIcon className="w-4 h-4" />
                </button>

                <input 
                  type="text" 
                  value={text}
                  onChange={e => onInputChange(e.target.value)}
                  placeholder="Tap to types... secure channels monitored." 
                  className="flex-1 bg-slate-900 border border-slate-900 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-550 focus:border-cyan-400"
                />

                <button 
                  type="submit" 
                  disabled={!text.trim() && !mediaUrl}
                  className="p-2.5 px-4 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-black font-semibold text-xs rounded-xl flex items-center justify-center shrink-0 transition-all active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col justify-center items-center text-slate-600 space-y-2.5 card p-8">
            <MessageSquare className="w-12 h-12 text-slate-700 opacity-40 animate-bounce" />
            <p className="text-sm font-semibold text-slate-400">Direct Chat Encryption Console</p>
            <p className="text-xs max-w-xs text-center leading-relaxed">Select any active group or friend room in the list to start conversations within certified community channels.</p>
          </div>
        )}

      </div>

      {/* CREATE GROUP OVERLAY MODAL */}
      {showCreateGroup && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex justify-center items-center p-4 z-50 animate-fadeIn">
          <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 p-6 rounded-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="font-bold text-white text-sm flex items-center gap-1.5"><Users className="w-4 h-4 text-cyan-400" /> Spawn Group Hub</h3>
              <button onClick={() => setShowCreateGroup(false)} className="text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <form onSubmit={handleCreateGroupSubmit} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">GROUP DISPLAY NAME</label>
                <input required type="text" value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="SF Gaming & Beer Lounge" className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white" />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">DESCRIPTION</label>
                <textarea value={groupDesc} onChange={e => setGroupDesc(e.target.value)} placeholder="Weekly meetups, pixel art, RPG board games." className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white resize-none h-16" />
              </div>

              <div className="space-y-1 hidden">
                <label className="text-[10px] text-slate-400 font-mono">GROUP AVATAR LINK (URL)</label>
                <input type="url" value={groupAvatar} onChange={e => setGroupAvatar(e.target.value)} placeholder="https://images.unsplash.com/..." className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white" />
              </div>

              {/* Invite active chat rooms list checklist */}
              <div className="space-y-1.5">
                <label className="text-[10px] text-slate-400 font-mono">INVITE COMPATIBLE FRIENDS ({channels.length})</label>
                <div className="p-2 border border-slate-800 bg-slate-950 rounded-lg max-h-32 overflow-y-auto space-y-1">
                  {channels.length === 0 ? (
                    <p className="text-[10px] text-slate-6   text-center py-2">Make friends first to spawn groups.</p>
                  ) : (
                    channels.map(chan => {
                      const isInvited = inviteFriendIds.includes(chan.friendId);
                      return (
                        <label key={chan.friendId} className="flex items-center gap-2 text-slate-350 cursor-pointer p-1 rounded hover:bg-slate-900 select-none">
                          <input 
                            type="checkbox" 
                            checked={isInvited} 
                            onChange={(e) => {
                              if (e.target.checked) setInviteFriendIds([...inviteFriendIds, chan.friendId]);
                              else setInviteFriendIds(inviteFriendIds.filter(id => id !== chan.friendId));
                            }}
                            className="accent-cyan-400" 
                          />
                          <img src={chan.photo} className="w-5 h-5 rounded-full object-cover" />
                          <span>{chan.fullname}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-800">
                <button type="button" onClick={() => setShowCreateGroup(false)} className="px-3.5 py-1.5 bg-slate-955 border border-slate-800 text-slate-300 rounded hover:bg-slate-800 transition-all font-semibold">Abort</button>
                <button type="submit" className="px-4 py-1.5 bg-cyan-400 hover:bg-cyan-300 text-black font-extrabold rounded transition-all">Launch Group</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
