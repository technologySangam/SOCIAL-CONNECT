import React, { useState } from "react";
import { motion } from "motion/react";
import { Mail, Lock, User as UserIcon, Calendar, Compass, Shield, MapPin, Eye, EyeOff, CheckCircle } from "lucide-react";
import { apiCall } from "../utils";
import { auth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "../firebase";

interface AuthScreensProps {
  onLoginSuccess: (data: { user: any; profile: any; location: any }) => void;
}

export function AuthScreens({ onLoginSuccess }: AuthScreensProps) {
  const [screen, setScreen] = useState<"login" | "register" | "verify">("login");
  
  // Login Form States
  const [loginIdentity, setLoginIdentity] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  
  // Registration Form States
  const [fullname, setFullname] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("1998-01-01");
  const [gender, setGender] = useState("Male");
  const [interestedIn, setInterestedIn] = useState("Both");
  const [city, setCity] = useState("San Francisco");
  
  // Verification States
  const [tempUserId, setTempUserId] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [testCodeSuggestion, setTestCodeSuggestion] = useState(""); // visible fallback code
  
  // General UI States
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdentity || !loginPassword) {
      setError("Please fill in both fields.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiCall("/api/auth/login", "POST", {
        usernameOrEmail: loginIdentity,
        password: loginPassword,
      });

      if (!data.user.isVerified) {
        setTempUserId(data.user.id);
        setMessage("Your account has not been verified yet. Please input verification code.");
        // Retrieve dynamic code
        try {
          const res = await apiCall("/api/auth/resend-code", "POST", { userId: data.user.id });
          setTestCodeSuggestion(res.codeSuggestion);
        } catch(e){}
        setScreen("verify");
      } else {
        // Authenticate inside Firebase Auth with the same credentials for session locking
        try {
          const matchedEmail = data.user.email;
          try {
            await signInWithEmailAndPassword(auth, matchedEmail, loginPassword);
          } catch (fbErr: any) {
            console.log("Firebase Auth entry lookup failed, attempt auto-sync onboarding:", fbErr);
            if (
              fbErr.code === "auth/user-not-found" || 
              fbErr.code === "auth/invalid-credential" || 
              fbErr.message?.includes("not-found") ||
              fbErr.message?.includes("invalid-credential")
            ) {
              await createUserWithEmailAndPassword(auth, matchedEmail, loginPassword);
            } else {
              throw fbErr;
            }
          }
        } catch (fbErr: any) {
          console.error("Firebase Auth Synchronization Failed:", fbErr);
          if (fbErr.code === "auth/operation-not-allowed" || fbErr.message?.includes("operation-not-allowed")) {
            setError("Authentication is functional, but Firebase Email/Password provider is disabled. Go to Firebase Console -> Authentication -> Sign-in Method to enable 'Email/Password'.");
            await new Promise(r => setTimeout(r, 4000));
          }
        }
        onLoginSuccess(data);
      }
    } catch (err: any) {
      setError(err.message || "Invalid Username or Password.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const data = await apiCall("/api/auth/register", "POST", {
        fullname,
        username,
        email,
        password,
        dateOfBirth,
        gender,
        interestedIn,
        city,
      });

      setTempUserId(data.userId);
      setTestCodeSuggestion(data.verificationCodeSuggestion);
      setMessage(data.message);
      setScreen("verify");
    } catch (err: any) {
      setError(err.message || "Registration failed. Verify username/email uniqueness.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await apiCall("/api/auth/verify", "POST", {
        userId: tempUserId,
        code: verificationCode
      });
      // Verification complete, navigate back to login or offer auto-login
      setMessage("Verification complete! You can login now.");
      setScreen("login");
      setLoginIdentity(email || username || "");
      setLoginPassword(password || "");
    } catch (err: any) {
      setError(err.message || "Verification code is incorrect.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError("");
    try {
      const data = await apiCall("/api/auth/resend-code", "POST", { userId: tempUserId });
      setTestCodeSuggestion(data.codeSuggestion);
      setMessage("A fresh verification code is available below.");
    } catch (err: any) {
      setError(err.message || "Unable to resend code.");
    }
  };

  return (
    <div id="auth-root" className="min-h-screen w-full flex flex-col justify-center items-center bg-radial from-slate-900 to-black px-4 py-12 selection:bg-cyan-500 selection:text-black">
      
      {/* Decorative Blur Orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-cyan-500/10 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-purple-500/10 blur-[100px] pointer-events-none" />

      {/* Brand Header */}
      <div className="text-center mb-8 z-10">
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="inline-flex items-center gap-2 px-3 py-1 bg-cyan-500/10 border border-cyan-500/20 rounded-full text-cyan-400 text-xs font-mono mb-4"
        >
          <Compass className="w-3.5 h-3.5 animate-spin-slow" /> Discover & Connect Nearby
        </motion.div>
        <h1 className="text-4xl font-extrabold text-white tracking-tight">
          Social<span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">Sphere</span>
        </h1>
        <p className="text-slate-400 text-sm mt-2 max-w-sm">
          Express yourself, find matching friends in your hometown, and chat instantly in premium real-time channels.
        </p>
      </div>

      {/* Auth Card Box */}
      <motion.div 
        layout
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md bg-slate-900/60 backdrop-blur-xl border border-slate-800 p-8 rounded-2xl shadow-2xl z-10 relative overflow-hidden"
      >
        {/* Banner Messages */}
        {error && (
          <div className="mb-6 p-4 bg-red-950/40 border border-red-500/30 rounded-xl text-red-200 text-xs text-center font-medium animate-pulse">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-6 p-4 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-emerald-200 text-xs text-center font-medium">
            {message}
          </div>
        )}

        {/* 1. LOGIN SCREEN */}
        {screen === "login" && (
          <form onSubmit={handleLogin} className="space-y-5">
            <h2 className="text-xl font-bold text-white mb-2">Welcome Back</h2>
            
            <div className="space-y-1">
              <label className="text-xs text-slate-400 font-mono">USERNAME OR EMAIL</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 w-4 h-4 text-slate-500" />
                <input 
                  type="text" 
                  value={loginIdentity}
                  onChange={e => setLoginIdentity(e.target.value)}
                  placeholder="name@example.com or username" 
                  className="w-full pl-10 pr-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-all font-sans"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-slate-400 font-mono">PASSWORD</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 w-4 h-4 text-slate-500" />
                <input 
                  type={showPass ? "text" : "password"}
                  value={loginPassword}
                  onChange={e => setLoginPassword(e.target.value)}
                  placeholder="••••••••" 
                  className="w-full pl-10 pr-10 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-all"
                />
                <button 
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-300"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-1.5 text-slate-400 select-none cursor-pointer">
                <input type="checkbox" className="accent-cyan-500 rounded bg-slate-950" defaultChecked />
                Remember me
              </label>
              <button 
                type="button" 
                onClick={() => alert("Simulating Reset Token Email validation logs can be reviewed in backend config.")}
                className="text-cyan-400 hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <button 
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-gradient-to-r from-cyan-500 to-purple-600 font-medium text-white text-sm rounded-xl hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50"
            >
              {loading ? "Decrypting account..." : "Access SocialSphere"}
            </button>

            <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-800/80">
              New to our local community?{" "}
              <button 
                type="button"
                onClick={() => { setScreen("register"); setError(""); setMessage(""); }}
                className="text-cyan-400 hover:underline font-semibold"
              >
                Sign Up Here
              </button>
            </div>
          </form>
        )}

        {/* 2. REGISTRATION SCREEN */}
        {screen === "register" && (
          <form onSubmit={handleRegister} className="space-y-4 max-h-[70vh] overflow-y-auto pr-2 custom-scrollbar">
            <h2 className="text-xl font-bold text-white mb-2">Build New Profile</h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">YOUR FULL NAME</label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-3 w-3.5 h-3.5 text-slate-500" />
                  <input 
                    type="text" 
                    required 
                    value={fullname}
                    onChange={e => setFullname(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full pl-9 pr-3 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">USERNAME HANDLE</label>
                <div className="relative">
                  <input 
                    type="text" 
                    required 
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="alex_rivera"
                    className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-all font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-slate-400 font-mono">EMAIL ADDRESS</label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 w-3.5 h-3.5 text-slate-500" />
                <input 
                  type="email" 
                  required 
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full pl-9 pr-3 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500 transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">PASSWORD</label>
                <input 
                  type="password" 
                  required 
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500 transition-all"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">DATE OF BIRTH</label>
                <input 
                  type="date" 
                  required 
                  value={dateOfBirth}
                  onChange={e => setDateOfBirth(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-cyan-500 transition-all text-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">GENDER IDENTITY</label>
                <select 
                  value={gender}
                  onChange={e => setGender(e.target.value)}
                  className="w-full px-2 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-cyan-500 transition-all"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Others">Others / Nonbinary</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono">INTERESTED IN</label>
                <select 
                  value={interestedIn}
                  onChange={e => setInterestedIn(e.target.value)}
                  className="w-full px-2 py-2 bg-slate-950/60 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-cyan-500 transition-all"
                >
                  <option value="Boys">Boys</option>
                  <option value="Girls">Girls</option>
                  <option value="Both">Both Boys & Girls</option>
                  <option value="Others">Others</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] text-slate-400 font-mono">CITY SELECTOR (COORDINATIVE FINDER)</label>
              <select 
                value={city}
                onChange={e => setCity(e.target.value)}
                className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-cyan-500 transition-all cursor-pointer"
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

            <button 
              type="submit"
              disabled={loading}
              className="w-full py-2.5 mt-2 bg-gradient-to-r from-purple-600 to-cyan-500 font-medium text-white text-xs rounded-xl hover:brightness-110 transition-all disabled:opacity-50"
            >
              {loading ? "Analyzing profile guidelines..." : "Verify & Activate Account"}
            </button>

            <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-800/80">
              Already a member?{" "}
              <button 
                type="button"
                onClick={() => { setScreen("login"); setError(""); setMessage(""); }}
                className="text-cyan-400 hover:underline font-semibold"
              >
                Sign In
              </button>
            </div>
          </form>
        )}

        {/* 3. EMAIL VERIFICATION SCREEN */}
        {screen === "verify" && (
          <form onSubmit={handleVerify} className="space-y-5">
            <h2 className="text-xl font-bold text-white mb-2">Verify Registration Coordinates</h2>
            
            {/* Real-time Code Suggestion Box for testing comfort! */}
            {testCodeSuggestion && (
              <div className="p-3.5 bg-cyan-950/40 border border-cyan-500/30 rounded-xl flex items-start gap-2.5 text-cyan-200">
                <CheckCircle className="w-5 h-5 shrink-0 mt-0.5 text-cyan-400 animate-pulse" />
                <div className="space-y-1">
                  <p className="text-xs font-semibold">Test Sandbox Environment Code</p>
                  <p className="text-[10px] text-cyan-300 font-mono">
                    To bypass external email requirements, use this OTP key:
                  </p>
                  <p className="text-lg font-mono font-black text-white bg-slate-950/80 px-2 py-0.5 rounded tracking-widest inline-block select-all">
                    {testCodeSuggestion}
                  </p>
                </div>
              </div>
            )}

            <p className="text-xs text-slate-400 font-sans leading-relaxed">
              We have generated a 6-digit confirmation key on back-end console logs. Access is completely restricted until key validation passes successfully.
            </p>

            <div className="space-y-1">
              <label className="text-xs text-slate-400 font-mono">6-DIGIT CODE</label>
              <input 
                type="text" 
                maxLength={6}
                required 
                value={verificationCode}
                onChange={e => setVerificationCode(e.target.value)}
                placeholder="123456"
                className="w-full text-center text-xl font-mono font-extrabold tracking-widest py-3 bg-slate-950 border border-slate-800 rounded-xl text-cyan-400 placeholder-slate-700 focus:outline-none focus:border-cyan-500 transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button 
                type="button"
                onClick={handleResendCode}
                className="py-2.5 bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded-xl hover:bg-slate-900 transition-all font-semibold"
              >
                Resend OTP Key
              </button>

              <button 
                type="submit"
                disabled={loading}
                className="py-2.5 bg-gradient-to-r from-cyan-500 to-purple-600 font-medium text-white text-xs rounded-xl hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50"
              >
                {loading ? "Checking..." : "Authorize Account"}
              </button>
            </div>

            <button 
              type="button" 
              onClick={() => { setScreen("login"); setError(""); setMessage(""); }}
              className="w-full text-center text-xs text-slate-500 hover:text-slate-300"
            >
              Abort verification and sign in instead
            </button>
          </form>
        )}

      </motion.div>
    </div>
  );
}
