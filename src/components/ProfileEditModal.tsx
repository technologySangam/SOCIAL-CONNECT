import React, { useState } from "react";
import { motion } from "motion/react";
import { Sliders, X, Check, ImageIcon } from "lucide-react";
import { apiCall } from "../utils";

interface ProfileEditModalProps {
  user: any;
  profile: any;
  onClose: () => void;
  onSaveSuccess: (updatedProfile: any, updatedUser: any) => void;
}

export function ProfileEditModal({ user, profile, onClose, onSaveSuccess }: ProfileEditModalProps) {
  const [photo, setPhoto] = useState(profile?.photo || "");
  const [coverPhoto, setCoverPhoto] = useState(profile?.coverPhoto || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [rawInterests, setRawInterests] = useState((profile?.interests || []).join(", "));
  const [fullname, setFullname] = useState(user?.fullname || "");
  const [city, setCity] = useState(user?.city || "");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // Split comma separated interests list
      const parsedInterests = rawInterests
        .split(",")
        .map(i => i.trim())
        .filter(i => i.length > 0);

      const res = await apiCall(`/api/users/${user.id}/profile`, "POST", {
        fullname: fullname.trim() || undefined,
        city: city || undefined,
        photo: photo.trim() || undefined,
        coverPhoto: coverPhoto.trim() || undefined,
        bio: bio.trim(),
        interests: parsedInterests
      });

      onSaveSuccess(res.profile, res.user);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed compliance validation rules.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="edit-profile-modal" className="fixed inset-0 bg-black/80 backdrop-blur-sm flex justify-center items-center p-4 z-50 animate-fadeIn text-xs text-white">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4">
        
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <h3 className="font-bold text-sm flex items-center gap-1.5 text-cyan-400">
            <Sliders className="w-4 h-4 animate-spin-slow" /> Modify Personal Metadata
          </h3>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-red-950/40 border border-red-500/20 text-red-250 text-[11px] rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-3">
          
          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-mono">FULL DISPLAY NAME</label>
            <input 
              type="text" 
              required
              value={fullname}
              onChange={e => setFullname(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className="text-[10px] text-slate-400 font-mono">PROFILE AVATAR LINK (URL)</label>
              <label className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono cursor-pointer transition-colors">
                [ Upload Photo ]
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onloadend = async () => {
                      const base64 = reader.result as string;
                      try {
                        const res = await apiCall("/api/upload", "POST", { fileData: base64, fileName: file.name });
                        setPhoto(res.url);
                      } catch (err: any) {
                        alert("Avatar upload failed. Check your Firebase Setup.");
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
            <input 
              type="url" 
              value={photo}
              onChange={e => setPhoto(e.target.value)}
              placeholder="https://images.unsplash.com/..."
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-500 font-mono text-[11px]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className="text-[10px] text-slate-400 font-mono">COVER LANDSCAPE BANNER (URL)</label>
              <label className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono cursor-pointer transition-colors">
                [ Upload Cover ]
                <input 
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onloadend = async () => {
                      const base64 = reader.result as string;
                      try {
                        const res = await apiCall("/api/upload", "POST", { fileData: base64, fileName: file.name });
                        setCoverPhoto(res.url);
                      } catch (err: any) {
                        alert("Cover upload failed. Check your Firebase Setup.");
                      }
                    };
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            </div>
            <input 
              type="url" 
              value={coverPhoto}
              onChange={e => setCoverPhoto(e.target.value)}
              placeholder="https://images.unsplash.com/..."
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-500 font-mono text-[11px]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-mono">ABOUT ME / BIOGRAPHY</label>
            <textarea 
              value={bio}
              onChange={e => setBio(e.target.value)}
              placeholder="Tell other nearby explorers about your life..."
              maxLength={150}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-white resize-none h-16 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-mono">COGNITIVE HOBBIES (COMMA SEPARATED)</label>
            <input 
              type="text" 
              value={rawInterests}
              onChange={e => setRawInterests(e.target.value)}
              placeholder="Hiking, Art, Crypto, Tennis, Gaming"
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-mono">RE-SET HOME TOWN RADIUS</label>
            <select 
              value={city}
              onChange={e => setCity(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-350 focus:outline-none cursor-pointer"
            >
              <option value="San Francisco">San Francisco (0 KM Centerpoint)</option>
              <option value="Oakland">Oakland (~10 KM)</option>
              <option value="Daly City">Daly City (~12 KM)</option>
              <option value="Berkeley">Berkeley (~18 KM)</option>
              <option value="San Jose">San Jose (~70 KM)</option>
              <option value="Los Angeles">Los Angeles (~560 KM)</option>
              <option value="New York">New York (~4700 KM)</option>
            </select>
          </div>

          <div className="flex gap-2 justify-end pt-3 border-t border-slate-800/80">
            <button 
              type="button" 
              onClick={onClose}
              className="px-3 py-1.5 bg-slate-950 border border-slate-800 text-slate-400 rounded-lg hover:bg-slate-800 hover:text-white transition-all font-semibold"
            >
              Cancel
            </button>
            <button 
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 bg-cyan-400 hover:bg-cyan-300 text-black font-extrabold rounded-lg flex items-center gap-1 transition-all"
            >
              {loading ? "Verifying compliance..." : <><Check className="w-3.5 h-3.5" /> Save Changes</>}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
