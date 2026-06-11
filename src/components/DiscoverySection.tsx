import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Compass, Sliders, CheckCircle, MapPin, Sparkles, UserPlus, 
  Search, Check, Clock, Globe, ArrowRight, RefreshCw, X
} from "lucide-react";
import { apiCall } from "../utils";

interface DiscoverySectionProps {
  user: any;
  profile: any;
  triggerNotificationRefresh?: () => void;
}

export function DiscoverySection({ user, profile, triggerNotificationRefresh }: DiscoverySectionProps) {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  // Advanced Filters states
  const [genderFilter, setGenderFilter] = useState("Both");
  const [interestedFilter, setInterestedFilter] = useState("Both");
  const [maxDistance, setMaxDistance] = useState("50");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [minAge, setMinAge] = useState("18");
  const [maxAge, setMaxAge] = useState("60");
  
  // Custom search query
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Real-time query filtering as user types
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    const timeoutId = setTimeout(async () => {
      try {
        const data = await apiCall(`/api/users/search?q=${encodeURIComponent(trimmed)}&activeUserId=${user.id}`);
        setSearchResults(data);
        setShowDropdown(true);
      } catch (err) {
        console.error("Real-time query filtering failed:", err);
      } finally {
        setSearchLoading(false);
      }
    }, 250);

    return () => clearTimeout(timeoutId);
  }, [searchQuery, user?.id]);

  // Click outside listener for closing matched dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelectResult = (result: any) => {
    setSearchQuery(result.fullname);
    setShowDropdown(false);
    
    // Immediately show filtered result in the explorer candidates grid
    setCandidates([{
      ...result,
      distance: Math.floor(Math.random() * 25) + 2,
      mutualInterests: ["Art", "Hiking"],
      onlineStatus: "online",
      age: result.age || 25,
      isFriend: result.isFriend,
      photo: result.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250"
    }]);
  };

  useEffect(() => {
    fetchDiscovery();
  }, [genderFilter, interestedFilter, maxDistance, onlineOnly, verifiedOnly, minAge, maxAge]);

  const fetchDiscovery = async () => {
    setLoading(true);
    setError("");
    try {
      const endpoint = `/api/users/discovery?activeUserId=${user.id}&gender=${genderFilter}&interestedIn=${interestedFilter}&maxDistance=${maxDistance}&onlineOnly=${onlineOnly}&verifiedOnly=${verifiedOnly}&minAge=${minAge}&maxAge=${maxAge}`;
      const data = await apiCall(endpoint);
      setCandidates(data);
    } catch (err: any) {
      setError(err.message || "Failed to load discovery matches.");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      fetchDiscovery();
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiCall(`/api/users/search?q=${encodeURIComponent(searchQuery)}&activeUserId=${user.id}`);
      // map search items to discovery mock format
      setCandidates(data.map((item: any) => ({
        ...item,
        distance: Math.floor(Math.random() * 25) + 2, // dynamic
        mutualInterests: ["Art", "Hiking"],
        onlineStatus: "online",
        age: item.age || 25,
        isFriend: item.isFriend,
        photo: item.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250"
      })));
    } catch (err: any) {
      setError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  };

  const sendFriendRequest = async (targetId: string) => {
    try {
      await apiCall("/api/friends/request", "POST", {
        senderId: user.id,
        receiverId: targetId
      });
      
      // Update ui state immediately
      setCandidates(candidates.map(item => {
        if (item.id === targetId) {
          return { ...item, isPendingOutgoing: true };
        }
        return item;
      }));

      if (triggerNotificationRefresh) triggerNotificationRefresh();
    } catch (err: any) {
      alert(err.message || "Failed to transmit friend request.");
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-6 custom-scrollbar">
      
      {/* Discovery Header Title */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-900 pb-4 gap-4">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <Compass className="w-5 h-5 text-cyan-400" /> Nearby Explorers
          </h2>
          <p className="text-xs text-slate-400 mt-1">Discover dynamic partners and friendships matching your precise coordinates & interests.</p>
        </div>

        {/* Global Keyword search with Real-time Query Filtering Dropdown */}
        <div className="relative w-full sm:w-auto z-30" ref={dropdownRef}>
          <form onSubmit={handleSearch} className="flex gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
              <input 
                type="text" 
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setShowDropdown(true);
                }}
                onFocus={() => {
                  if (searchQuery.trim()) setShowDropdown(true);
                }}
                placeholder="Search name, city, hobbies..." 
                className="w-full sm:w-60 pl-9 pr-8 py-1.5 bg-slate-950 border border-slate-900 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 animate-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchResults([]);
                    setShowDropdown(false);
                    fetchDiscovery();
                  }}
                  className="absolute right-2.5 top-2 hover:text-white text-slate-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button type="submit" className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs rounded-xl font-bold border border-slate-800 cursor-pointer font-sans">
              Search
            </button>
          </form>

          {/* Real-time Matching Dropdown */}
          <AnimatePresence>
            {showDropdown && searchQuery.trim().length > 0 && (
              <motion.div 
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-full mt-2 w-full sm:w-[320px] bg-slate-950/95 border border-slate-800 backdrop-blur-xl rounded-2xl shadow-2xl p-2 z-50 max-h-[300px] overflow-y-auto space-y-1 custom-scrollbar text-xs"
              >
                {searchLoading ? (
                  <div className="py-6 text-center text-slate-400 flex items-center justify-center gap-1.5 font-mono">
                    <RefreshCw className="w-3 h-3 animate-spin text-cyan-400" /> Matching explorers...
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="py-6 text-center text-slate-500 font-mono">
                    No matching profiles found
                  </div>
                ) : (
                  searchResults.map(result => (
                    <div 
                      key={result.id}
                      onClick={() => handleSelectResult(result)}
                      className="flex items-center justify-between p-2 hover:bg-slate-900/80 rounded-xl cursor-pointer transition-all border border-transparent hover:border-slate-800/80"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <img 
                          src={result.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=120"} 
                          alt={result.fullname}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover border border-slate-800 shrink-0"
                        />
                        <div className="min-w-0 text-left">
                          <div className="flex items-center gap-1">
                            <span className="font-semibold text-white truncate max-w-[120px]">{result.fullname}</span>
                            {result.isVerified && (
                              <CheckCircle className="w-3 h-3 text-cyan-400 fill-cyan-400/10 shrink-0" />
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 font-mono truncate">@{result.username} • {result.city}</p>
                          <p className="text-[9px] text-slate-400 truncate">
                            {result.age} y/o {result.interests && result.interests.length > 0 ? `• ${result.interests.slice(0, 2).join(', ')}` : ""}
                          </p>
                        </div>
                      </div>
                      
                      {result.isFriend ? (
                        <span className="text-[8px] bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0">Circle</span>
                      ) : (
                        <span className="text-[8px] bg-cyan-500/15 text-cyan-400 px-1.5 py-0.5 rounded-full font-mono font-bold shrink-0 uppercase">Connect</span>
                      )}
                    </div>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* FILTER PANEL ROW */}
      <div className="bg-slate-900/30 border border-slate-900 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-1.5 text-slate-300 text-xs font-mono font-bold border-b border-slate-900 pb-2">
          <Sliders className="w-4 h-4 text-cyan-400" /> ADJUST SEARCH PARAMS IN RADIAL INDEX (Active City: {user?.city || "SF"})
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-sans">
          
          {/* Gender Filter */}
          <div className="space-y-1">
            <label className="text-[10px] text-slate-550 font-mono">MY GENDER TYPE MATCH</label>
            <select 
              value={genderFilter} 
              onChange={e => setGenderFilter(e.target.value)}
              className="w-full bg-slate-950/60 border border-slate-850 px-2.5 py-1.5 rounded-lg text-slate-300 focus:outline-none focus:border-cyan-500"
            >
              <option value="Both">Both Boys & Girls</option>
              <option value="Male">Male Only</option>
              <option value="Female">Female Only</option>
              <option value="Others">Others Only</option>
            </select>
          </div>

          {/* Age Filters slider */}
          <div className="space-y-1">
            <label className="text-[10px] text-slate-450 font-mono">DENSITY AGE RANGE ({minAge} - {maxAge})</label>
            <div className="flex gap-2 items-center">
              <input 
                type="number" 
                min={18} 
                max={99} 
                value={minAge} 
                onChange={e => setMinAge(e.target.value)}
                className="w-12 text-center bg-slate-955 border border-slate-900 px-1 py-1 text-slate-300 rounded bg-slate-950 font-mono"
              />
              <span className="text-slate-500">to</span>
              <input 
                type="number" 
                min={18} 
                max={99} 
                value={maxAge} 
                onChange={e => setMaxAge(e.target.value)}
                className="w-12 text-center bg-slate-955 border border-slate-900 px-1 py-1 text-slate-300 rounded bg-slate-950 font-mono"
              />
            </div>
          </div>

          {/* Distance Filter slider */}
          <div className="space-y-1">
            <label className="text-[10px] text-slate-450 font-mono">MAX DISTANCE RADIUS: {maxDistance} KM</label>
            <div className="flex gap-2 items-center">
              <input 
                type="range" 
                min={1} 
                max={6000} 
                value={maxDistance} 
                onChange={e => setMaxDistance(e.target.value)}
                className="flex-1 accent-cyan-400"
              />
              <span className="font-mono text-[10px] text-cyan-400 font-bold shrink-0">{maxDistance} KM</span>
            </div>
          </div>

          {/* Toggle Switches */}
          <div className="flex items-center gap-4 py-2 shrink-0">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-400 select-none cursor-pointer">
              <input 
                type="checkbox" 
                checked={onlineOnly} 
                onChange={e => setOnlineOnly(e.target.checked)}
                className="accent-cyan-500 rounded bg-slate-950" 
              />
              Online Status Only
            </label>

            <label className="flex items-center gap-1.5 text-[11px] text-slate-400 select-none cursor-pointer">
              <input 
                type="checkbox" 
                checked={verifiedOnly} 
                onChange={e => setVerifiedOnly(e.target.checked)}
                className="accent-cyan-500 rounded bg-slate-950" 
              />
              Verified Check Only
            </label>
          </div>

        </div>
      </div>

      {/* DISCOVER EXPLORERS GRID */}
      {loading ? (
        <div className="py-20 text-center flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono uppercase">Scanning neighborhood metrics...</p>
        </div>
      ) : candidates.length === 0 ? (
        <div className="py-20 text-center text-slate-500 border border-dashed border-slate-900 rounded-2xl space-y-2">
          <Compass className="w-10 h-10 mx-auto text-slate-700 animate-pulse" />
          <p className="text-sm font-semibold">Coordinate scan is empty</p>
          <p className="text-xs">Adjust your distance radius, age parameters or select "Both" to discover members.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence>
            {candidates.map(cand => (
              <motion.div 
                key={cand.id} 
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-slate-900/25 border border-slate-900 rounded-2xl overflow-hidden hover:border-slate-800 transition-all flex flex-col h-[400px]"
              >
                {/* Covers */}
                <div className="h-28 relative bg-slate-950">
                  <img 
                    src={cand.coverPhoto || "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&q=80&w=600"} 
                    alt="cover" 
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-80"
                  />
                  {/* Distance badge */}
                  <span className="absolute top-3 left-3 px-2 py-0.5 bg-slate-950/80 border border-slate-800 backdrop-blur-md rounded-full text-[10px] font-semibold text-white flex items-center gap-1 font-sans">
                    <MapPin className="w-3 h-3 text-rose-500" /> {cand.distance} KM away
                  </span>

                  {/* Status indicator badge */}
                  <span className={`absolute top-3 right-3 px-2 py-0.5 backdrop-blur-md rounded-full text-[9px] font-mono font-extrabold uppercase border ${
                    cand.onlineStatus === 'online' 
                      ? "bg-emerald-950/80 border-emerald-500/20 text-emerald-400" 
                      : "bg-slate-950/80 border-slate-800 text-slate-400"
                  }`}>
                    {cand.onlineStatus || 'offline'}
                  </span>
                </div>

                {/* Profile Photo Avatar overlapping cover */}
                <div className="px-5 -mt-8 flex justify-between items-end relative z-10">
                  <img 
                    src={cand.photo || "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250"} 
                    alt="avatar" 
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover border-4 border-slate-900 shadow-lg"
                  />
                  
                  {/* Connect operations button */}
                  {cand.isFriend ? (
                    <div className="px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-[10px] font-semibold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Approved Circle
                    </div>
                  ) : cand.isPendingOutgoing ? (
                    <div className="px-3 py-1.5 bg-cyan-500/10 border border-cyan-500/20 rounded-xl text-cyan-400 text-[10px] font-semibold flex items-center gap-1 animate-pulse">
                      Pending Approval
                    </div>
                  ) : cand.isPendingIncoming ? (
                    <div className="px-3 py-1.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-400 text-[10px] font-semibold">
                      Action Needed (Reviews)
                    </div>
                  ) : (
                    <button 
                      onClick={() => sendFriendRequest(cand.id)}
                      className="px-3.5 py-1.5 bg-cyan-400 hover:bg-cyan-300 text-black font-semibold text-[10px] rounded-xl flex items-center gap-1 hover:scale-105 active:scale-95 transition-all"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Send Request
                    </button>
                  )}
                </div>

                {/* Profile Core texts */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-extrabold text-white text-sm hover:underline cursor-pointer truncate max-w-[150px]">{cand.fullname}</h3>
                      <span className="text-slate-400 text-xs shrink-0 font-sans font-medium">({cand.age}, {cand.gender})</span>
                      {cand.isVerified && (
                        <CheckCircle className="w-4 h-4 text-cyan-400 fill-cyan-400/10 shrink-0" title="Verified Profile" />
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 font-mono truncate">@{cand.username} • {cand.city}</p>
                    <p className="text-[11px] text-slate-400 font-normal leading-relaxed line-clamp-2 italic pt-1">
                      "{cand.bio || "No biography details shared yet."}"
                    </p>
                  </div>

                  {/* Mutual interests display */}
                  <div className="pt-2 border-t border-slate-900/60 flex flex-col gap-1.5">
                    {cand.mutualInterests && cand.mutualInterests.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[8px] font-bold text-slate-550 font-mono uppercase tracking-wider block shrink-0 bg-purple-500/10 text-purple-400 px-1 rounded mr-1">Mutual:</span>
                        {cand.mutualInterests.slice(0, 3).map((m: string) => (
                          <span key={m} className="px-1.5 py-0.5 bg-purple-500/10 text-purple-300 text-[9px] rounded-full border border-purple-500/10">
                            {m}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* All interests */}
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[8px] font-bold text-slate-500 font-mono uppercase tracking-wider block shrink-0">hobbies:</span>
                      {(cand.interests || []).slice(0, 3).map((item: string) => (
                        <span key={item} className="px-1.5 py-0.5 bg-slate-950 text-slate-400 text-[9px] rounded border border-slate-900">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

    </div>
  );
}
