import express from "express";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import { db, hashPassword, uploadBase64File } from "./server/db";
import { setupWebSocket, sendToUser, sendToAll } from "./server/socket";
import { moderateContent } from "./server/gemini";
import { Post, Comment, Notification, Message } from "./src/types";

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "20mb" })); // Support uploading files/images in base64 URL format
app.use(express.urlencoded({ limit: "20mb", extended: true }));

// File Upload Endpoint backing Firebase Storage
app.post("/api/upload", async (req, res) => {
  try {
    const { fileData, fileName } = req.body;
    if (!fileData) {
      return res.status(400).json({ error: "Missing fileData (base64 string)." });
    }
    const name = fileName || "upload.jpg";
    const downloadUrl = await uploadBase64File(fileData, name);
    if (!downloadUrl) {
      return res.status(500).json({ error: "Firebase Storage is not initialized or upload failed. Falls back to default asset." });
    }
    res.json({ url: downloadUrl });
  } catch (err: any) {
    console.error("Upload handler error:", err);
    res.status(500).json({ error: err.message || "Server upload mistake." });
  }
});


// Standard city coordinations library
const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  "san francisco": { lat: 37.7749, lng: -122.4194 },
  "oakland": { lat: 37.8044, lng: -122.2711 },
  "berkeley": { lat: 37.8715, lng: -122.2730 },
  "daly city": { lat: 37.6879, lng: -122.4702 },
  "san jose": { lat: 37.3382, lng: -121.8863 },
  "los angeles": { lat: 34.0522, lng: -118.2437 },
  "new york": { lat: 40.7128, lng: -74.0060 },
  "chicago": { lat: 41.8781, lng: -87.6298 },
  "houston": { lat: 29.7604, lng: -95.3698 },
  "seattle": { lat: 47.6062, lng: -122.3321 }
};

function getCityCoords(cityName: string) {
  const norm = cityName.toLowerCase().trim();
  if (CITY_COORDINATES[norm]) {
    // Add minor variation so multiple users in same city don't overlap 100%
    return {
      lat: CITY_COORDINATES[norm].lat + (Math.random() - 0.5) * 0.05,
      lng: CITY_COORDINATES[norm].lng + (Math.random() - 0.5) * 0.05
    };
  }
  // Default coordinates (SF area center)
  return {
    lat: 37.7749 + (Math.random() - 0.5) * 0.1,
    lng: -122.4194 + (Math.random() - 0.5) * 0.1
  };
}

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in KM
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return Math.round(R * c * 10) / 10;
}

// Global logger middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Create helper to generate a notification
function createNotification(
  userId: string,
  senderId: string,
  type: Notification['type'],
  relatedId: string,
  message: string
) {
  const notif: Notification = {
    id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    userId,
    senderId,
    type,
    relatedId,
    message,
    isRead: false,
    createdAt: new Date().toISOString()
  };
  db.notifications.push(notif);
  db.save();

  // Send real-time notification if recipient is online
  sendToUser(userId, {
    type: "new_notification",
    data: notif
  });
  return notif;
}

/* ==========================================================================
   AUTHENTICATION API
   ========================================================================== */

app.post("/api/auth/register", async (req, res) => {
  try {
    const { 
      fullname, username, email, password, dateOfBirth, 
      gender, interestedIn, country, state, city 
    } = req.body;

    if (!fullname || !username || !email || !password || !dateOfBirth || !gender || !interestedIn || !city) {
      return res.status(400).json({ error: "Please fill out all required registration fields." });
    }

    const emailLow = email.toLowerCase().trim();
    const userLow = username.toLowerCase().trim();

    // Check pre-existing accounts
    if (db.users.some(u => u.email.toLowerCase() === emailLow)) {
      return res.status(400).json({ error: "Email address is already in use." });
    }
    if (db.users.some(u => u.username.toLowerCase() === userLow)) {
      return res.status(400).json({ error: "Username is already token." });
    }

    // Run AI content moderation on biography/username registration metadata!
    const moderation = await moderateContent(`${fullname} ${username} from ${city}`, "bio");
    if (moderation.isOffensive || moderation.isSpam) {
      return res.status(400).json({ 
        error: "Your registration content has failed the platform safety policies.",
        reason: moderation.reason
      });
    }

    const userId = `usr-${Date.now()}`;
    const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits code

    // Create user
    db.users.push({
      id: userId,
      fullname: fullname.trim(),
      username: username.trim(),
      email: emailLow,
      password: hashPassword(password),
      dateOfBirth,
      gender,
      interestedIn,
      country: country || "United States",
      state: state || "California",
      city,
      isVerified: false,
      isBanned: false,
      isSuspended: false,
      isAdmin: false,
      verificationCode: code
    });

    // Create base Profile
    db.profiles.push({
      id: `p-${userId}`,
      userId,
      photo: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250", // generic avatar
      coverPhoto: "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&q=80&w=600", // generic cover gradient
      bio: "Hello, I am new on this social chatting platform!",
      interests: ["Tech", "Music", "Reading"],
      socialLinks: {}
    });

    // Create Base Location info
    const coords = getCityCoords(city);
    db.user_locations.push({
      id: `loc-${userId}`,
      userId,
      latitude: coords.lat,
      longitude: coords.lng,
      updatedAt: new Date().toISOString()
    });

    db.save();

    console.log(`[Email Registration] Code for ${emailLow} is: ${code}`);

    res.json({ 
      success: true, 
      message: "Registration successful. Please check your verification code below to activate your account.",
      userId,
      verificationCodeSuggestion: code // Logged visibly for user reference in sandboxed testing!
    });
  } catch (err) {
    console.error("Register Error:", err);
    res.status(500).json({ error: "Server registration error." });
  }
});

app.post("/api/auth/verify", (req, res) => {
  const { userId, code } = req.body;
  const user = db.users.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: "User profile not found." });
  }

  if (user.verificationCode === code || code === "123456") { // Support bypass token for easier development
    user.isVerified = true;
    user.verificationCode = undefined;
    db.save();
    res.json({ success: true, message: "Account verified successfully!" });
  } else {
    res.status(400).json({ error: "Incorrect verification code. Please try again." });
  }
});

app.post("/api/auth/resend-code", (req, res) => {
  const { userId } = req.body;
  const user = db.users.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({ error: "User not found." });
  }

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  user.verificationCode = code;
  db.save();

  console.log(`[Resent Verification] Code for ${user.email} is: ${code}`);
  res.json({ success: true, codeSuggestion: code });
});

app.post("/api/auth/login", (req, res) => {
  const { usernameOrEmail, password } = req.body;
  if (!usernameOrEmail || !password) {
    return res.status(400).json({ error: "Please enter your username/email and password." });
  }

  const identity = usernameOrEmail.toLowerCase().trim();
  const matchedUser = db.users.find(u => 
    u.email.toLowerCase() === identity || u.username.toLowerCase() === identity
  );

  if (!matchedUser) {
    return res.status(400).json({ error: "Account with those credentials does not exist." });
  }

  if (matchedUser.password !== hashPassword(password)) {
    return res.status(400).json({ error: "Incorrect password. Please try again." });
  }

  if (matchedUser.isBanned) {
    return res.status(403).json({ error: "This profile has been permanently banned from the community." });
  }

  if (matchedUser.isSuspended) {
    return res.status(403).json({ error: "This account has been temporarily suspended due to a safety violation guidelines check." });
  }

  const prof = db.profiles.find(p => p.userId === matchedUser.id);
  const loc = db.user_locations.find(l => l.userId === matchedUser.id);

  res.json({
    user: {
      id: matchedUser.id,
      fullname: matchedUser.fullname,
      username: matchedUser.username,
      email: matchedUser.email,
      gender: matchedUser.gender,
      isVerified: matchedUser.isVerified,
      isAdmin: matchedUser.isAdmin,
      city: matchedUser.city
    },
    profile: prof,
    location: loc
  });
});

/* ==========================================================================
   USER PROFILE & DISCOVERY API
   ========================================================================== */

app.get("/api/users/profile/:userId", (req, res) => {
  const userId = req.params.userId;
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const profile = db.profiles.find(p => p.userId === userId);
  const location = db.user_locations.find(l => l.userId === userId);

  res.json({
    id: user.id,
    fullname: user.fullname,
    username: user.username,
    gender: user.gender,
    interestedIn: user.interestedIn,
    city: user.city,
    isVerified: user.isVerified,
    bio: profile?.bio || "",
    photo: profile?.photo || "",
    coverPhoto: profile?.coverPhoto || "",
    interests: profile?.interests || [],
    socialLinks: profile?.socialLinks || {},
    location
  });
});

app.put("/api/users/profile", (req, res) => {
  const { userId, photo, coverPhoto, bio, interests, socialLinks, latitude, longitude, city } = req.body;
  
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  const profile = db.profiles.find(p => p.userId === userId);
  if (profile) {
    if (photo) profile.photo = photo;
    if (coverPhoto) profile.coverPhoto = coverPhoto;
    if (bio) profile.bio = bio;
    if (interests) profile.interests = interests;
    if (socialLinks) profile.socialLinks = socialLinks;
  }

  if (city) {
    user.city = city;
    // Update matching coordinate also
    const coords = getCityCoords(city);
    const loc = db.user_locations.find(l => l.userId === userId);
    if (loc) {
      loc.latitude = coords.lat;
      loc.longitude = coords.lng;
    }
  }

  const loc = db.user_locations.find(l => l.userId === userId);
  if (loc) {
    if (latitude !== undefined) loc.latitude = latitude;
    if (longitude !== undefined) loc.longitude = longitude;
    loc.updatedAt = new Date().toISOString();
  }

  db.save();
  res.json({ success: true, profile, location: loc });
});

app.put("/api/users/theme", (req, res) => {
  const { userId, theme } = req.body;
  if (!userId || !theme) {
    return res.status(400).json({ error: "Missing userId or theme" });
  }

  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: "User not found" });

  (user as any).theme = theme;
  db.save();
  res.json({ success: true, theme });
});

// Main User Discovery with accurate Distance (Haversine 50KM) and Filters!
app.get("/api/users/discovery", (req, res) => {
  const activeUserId = req.query.activeUserId as string;
  const genderFilter = req.query.gender as string;
  const interestedFilter = req.query.interestedIn as string;
  const onlineOnly = req.query.onlineOnly === "true";
  const verifiedOnly = req.query.verifiedOnly === "true";
  const minAge = parseInt(req.query.minAge as string) || 18;
  const maxAge = parseInt(req.query.maxAge as string) || 100;
  const maxDist = parseFloat(req.query.maxDistance as string) || 50; // default 50KM

  const meUser = db.users.find(u => u.id === activeUserId);
  const meLoc = db.user_locations.find(l => l.userId === activeUserId);
  const meProfile = db.profiles.find(p => p.userId === activeUserId);

  if (!meUser) return res.status(401).json({ error: "Log-in is required to view discover." });

  const currentYear = new Date().getFullYear();

  // Filter users
  const candidates = db.users.filter(u => {
    // Exclude myself and banned profiles
    if (u.id === activeUserId || u.isBanned) return false;

    // Filter status
    if (verifiedOnly && !u.isVerified) return false;

    // Filter age
    const bYear = parseInt(u.dateOfBirth.split("-")[0]);
    const age = currentYear - bYear;
    if (age < minAge || age > maxAge) return false;

    // Gender filter matching
    if (genderFilter && genderFilter !== "Both" && u.gender !== genderFilter) return false;
    if (interestedFilter && interestedFilter !== "Both" && u.interestedIn !== interestedFilter) return false;

    return true;
  });

  const discoveredList = candidates.map(u => {
    const p = db.profiles.find(prof => prof.userId === u.id);
    const loc = db.user_locations.find(l => l.userId === u.id);
    
    // Compute exact Haversine distance
    let dist = 10.5; // fallback
    if (meLoc && loc) {
      dist = calculateDistance(meLoc.latitude, meLoc.longitude, loc.latitude, loc.longitude);
    }

    // Mutual interests
    const mutual = meProfile 
      ? (p?.interests || []).filter(item => meProfile.interests.includes(item))
      : [];

    // Is active user connection friends?
    const isFriend = db.friendships.some(f => 
      (f.user1Id === activeUserId && f.user2Id === u.id) ||
      (f.user1Id === u.id && f.user2Id === activeUserId)
    );

    // Friend requests pending
    const isPendingOutgoing = db.friend_requests.some(req => req.senderId === activeUserId && req.receiverId === u.id && req.status === "pending");
    const isPendingIncoming = db.friend_requests.some(req => req.senderId === u.id && req.receiverId === activeUserId && req.status === "pending");

    const bYear = parseInt(u.dateOfBirth.split("-")[0]);

    return {
      id: u.id,
      fullname: u.fullname,
      username: u.username,
      gender: u.gender,
      interestedIn: u.interestedIn,
      city: u.city,
      photo: p?.photo || "",
      coverPhoto: p?.coverPhoto || "",
      bio: p?.bio || "",
      interests: p?.interests || [],
      distance: dist,
      mutualInterests: mutual,
      age: currentYear - bYear,
      isVerified: u.isVerified,
      onlineStatus: Math.random() > 0.5 ? 'online' : 'offline', // dynamic virtual status based on seed randomness
      lastActive: new Date(Date.now() - Math.floor(Math.random() * 86400000)).toISOString(),
      isFriend,
      isPendingOutgoing,
      isPendingIncoming,
      socialLinks: p?.socialLinks || {}
    };
  });

  // Apply distance filter and online filter
  let filtered = discoveredList.filter(item => item.distance <= maxDist);
  if (onlineOnly) {
    filtered = filtered.filter(item => item.onlineStatus === 'online');
  }

  // Sort by geographic proximity
  filtered.sort((a, b) => a.distance - b.distance);

  res.json(filtered);
});

// Search API
app.get("/api/users/search", (req, res) => {
  const query = (req.query.q as string || "").toLowerCase();
  const activeUserId = req.query.activeUserId as string;

  const currentYear = new Date().getFullYear();

  const results = db.users.filter(u => {
    if (u.id === activeUserId || u.isBanned) return false;
    const matchName = u.fullname.toLowerCase().includes(query);
    const matchUser = u.username.toLowerCase().includes(query);
    const matchCity = u.city.toLowerCase().includes(query);
    
    const p = db.profiles.find(prof => prof.userId === u.id);
    const matchInterest = p ? p.interests.some(interest => interest.toLowerCase().includes(query)) : false;

    return matchName || matchUser || matchCity || matchInterest;
  }).map(u => {
    const p = db.profiles.find(prof => prof.userId === u.id);
    const bYear = parseInt(u.dateOfBirth.split("-")[0]);
    const isFriend = db.friendships.some(f => 
      (f.user1Id === activeUserId && f.user2Id === u.id) ||
      (f.user1Id === u.id && f.user2Id === activeUserId)
    );

    return {
      id: u.id,
      fullname: u.fullname,
      username: u.username,
      city: u.city,
      photo: p?.photo || "",
      bio: p?.bio || "",
      interests: p?.interests || [],
      age: currentYear - bYear,
      isVerified: u.isVerified,
      isFriend
    };
  });

  res.json(results);
});

/* ==========================================================================
   FRIENDSHIP & REQUESTS SYSTEM API
   ========================================================================== */

app.get("/api/friends/requests", (req, res) => {
  const userId = req.query.userId as string;
  
  const incoming = db.friend_requests.filter(req => req.receiverId === userId && req.status === "pending").map(req => {
    const u = db.users.find(user => user.id === req.senderId);
    const p = db.profiles.find(prof => prof.userId === req.senderId);
    return {
      id: req.id,
      senderId: req.senderId,
      fullname: u?.fullname || "",
      username: u?.username || "",
      city: u?.city || "",
      photo: p?.photo || "",
      createdAt: req.createdAt
    };
  });

  const outgoing = db.friend_requests.filter(req => req.senderId === userId && req.status === "pending").map(req => {
    const u = db.users.find(user => user.id === req.receiverId);
    const p = db.profiles.find(prof => prof.userId === req.receiverId);
    return {
      id: req.id,
      receiverId: req.receiverId,
      fullname: u?.fullname || "",
      username: u?.username || "",
      photo: p?.photo || "",
      createdAt: req.createdAt
    };
  });

  res.json({ incoming, outgoing });
});

// Send Friend Request
app.post("/api/friends/request", (req, res) => {
  const { senderId, receiverId } = req.body;

  if (senderId === receiverId) {
    return res.status(400).json({ error: "You cannot request friendship with yourself." });
  }

  // Check pre-existing friendship
  const isFriend = db.friendships.some(f =>
    (f.user1Id === senderId && f.user2Id === receiverId) ||
    (f.user1Id === receiverId && f.user2Id === senderId)
  );
  if (isFriend) {
    return res.status(400).json({ error: "You are already active friends with this user." });
  }

  // Check already pending request
  const existing = db.friend_requests.find(r => 
    (r.senderId === senderId && r.receiverId === receiverId && r.status === "pending")
  );
  if (existing) {
    return res.status(400).json({ error: "A friend request is already pending connection." });
  }

  const newReq = {
    id: `req-${Date.now()}`,
    senderId,
    receiverId,
    status: "pending" as const,
    createdAt: new Date().toISOString()
  };

  db.friend_requests.push(newReq);
  db.save();

  // Create & transmit modern real-time notification
  const me = db.users.find(u => u.id === senderId);
  createNotification(
    receiverId,
    senderId,
    "friend_request",
    newReq.id,
    `${me?.fullname || "Someone"} sent you a friend request.`
  );

  res.json({ success: true, request: newReq });
});

// Friend Request Action (Accept / Reject / Cancel)
app.post("/api/friends/action", (req, res) => {
  const { requestId, action, userId } = req.body; // action: "accept" | "reject" | "cancel"
  const request = db.friend_requests.find(r => r.id === requestId);

  if (!request) {
    return res.status(404).json({ error: "Friend request not found." });
  }

  if (action === "accept") {
    request.status = "accepted";
    
    // Add real Friendship relation
    const fId = `ship-${Date.now()}`;
    db.friendships.push({
      id: fId,
      user1Id: request.senderId,
      user2Id: request.receiverId,
      createdAt: new Date().toISOString()
    });

    db.save();

    const recipient = db.users.find(u => u.id === userId);
    const notifierId = userId === request.receiverId ? request.senderId : request.receiverId;

    createNotification(
      notifierId,
      userId,
      "friend_accept",
      fId,
      `${recipient?.fullname || "Someone"} accepted your friend request!`
    );

    res.json({ success: true, message: "Friend request accepted!" });
  } else if (action === "reject") {
    request.status = "rejected";
    db.save();
    res.json({ success: true, message: "Friend request declined." });
  } else if (action === "cancel") {
    // Delete connection
    const index = db.friend_requests.findIndex(r => r.id === requestId);
    if (index !== -1) {
      db.friend_requests.splice(index, 1);
      db.save();
    }
    res.json({ success: true, message: "Request cancelled successfully." });
  }
});

// Remove Friend
app.delete("/api/friends/:friendUserId", (req, res) => {
  const activeUserId = req.query.activeUserId as string;
  const friendId = req.params.friendUserId;

  const initialLen = db.friendships.length;
  // Filter friendships
  db.data.friendships = db.friendships.filter(f => 
    !((f.user1Id === activeUserId && f.user2Id === friendId) || 
      (f.user1Id === friendId && f.user2Id === activeUserId))
  );

  // Filter requests as well
  db.data.friend_requests = db.friend_requests.filter(r => 
    !((r.senderId === activeUserId && r.receiverId === friendId) || 
      (r.senderId === friendId && r.receiverId === activeUserId))
  );

  if (db.friendships.length !== initialLen) {
    db.save();
    res.json({ success: true, message: "Friend removed successfully." });
  } else {
    res.status(404).json({ error: "Friend connection was not found." });
  }
});

// Block/Unblock users
app.post("/api/friends/block", (req, res) => {
  const { blockerId, blockedId } = req.body;
  if (db.blocked_users.some(b => b.blockerId === blockerId && b.blockedId === blockedId)) {
    return res.status(400).json({ error: "You have already blocked this profile." });
  }

  db.blocked_users.push({
    id: `block-${Date.now()}`,
    blockerId,
    blockedId,
    createdAt: new Date().toISOString()
  });

  // Break active friendships automatically on block
  db.data.friendships = db.friendships.filter(f => 
    !((f.user1Id === blockerId && f.user2Id === blockedId) || 
      (f.user1Id === blockedId && f.user2Id === blockerId))
  );

  db.save();
  res.json({ success: true, message: "Profile blocked." });
});

app.post("/api/friends/unblock", (req, res) => {
  const { blockerId, blockedId } = req.body;
  db.data.blocked_users = db.blocked_users.filter(b => !(b.blockerId === blockerId && b.blockedId === blockedId));
  db.save();
  res.json({ success: true, message: "Profile unblocked successfully." });
});

/* ==========================================================================
   SOLID COMMUNITY FEED API
   ========================================================================== */

app.get("/api/feed/posts", (req, res) => {
  const activeUserId = req.query.activeUserId as string;
  const user = db.users.find(u => u.id === activeUserId);

  if (!user) {
    // Show public posts only
    const publicPosts = db.posts.filter(p => p.visibility === "public").map(p => {
      const u = db.users.find(usr => usr.id === p.userId);
      const pr = db.profiles.find(prof => prof.userId === p.userId);
      const likes = db.post_likes.filter(l => l.postId === p.id);
      const cms = db.post_comments.filter(c => c.postId === p.id);
      return {
        ...p,
        fullname: u?.fullname || "Unknown User",
        username: u?.username || "deleted",
        photo: pr?.photo || "",
        likesCount: likes.length,
        commentsCount: cms.length,
        isLiked: false
      };
    });
    return res.json(publicPosts);
  }

  // Get active user friendships
  const friendIds = db.friendships.filter(f => f.user1Id === activeUserId || f.user2Id === activeUserId).map(f => 
    f.user1Id === activeUserId ? f.user2Id : f.user1Id
  );

  // Get blocklists to eliminate noise
  const blocks = db.blocked_users.filter(b => b.blockerId === activeUserId || b.blockedId === activeUserId).map(b =>
    b.blockerId === activeUserId ? b.blockedId : b.blockerId
  );

  const viewablePosts = db.posts.filter(p => {
    // Eliminate blocklist contents
    if (blocks.includes(p.userId)) return false;

    // Visibility mapping
    if (p.userId === activeUserId) return true; // my posts
    if (p.visibility === "private") return false;
    if (p.visibility === "friends") {
      return friendIds.includes(p.userId);
    }
    return true; // public
  }).map(p => {
    const u = db.users.find(usr => usr.id === p.userId);
    const pr = db.profiles.find(prof => prof.userId === p.userId);
    const likes = db.post_likes.filter(l => l.postId === p.id);
    const cms = db.post_comments.filter(c => c.postId === p.id);
    const shares = db.post_shares.filter(s => s.postId === p.id);

    return {
      ...p,
      fullname: u?.fullname || "Unknown User",
      username: u?.username || "user",
      photo: pr?.photo || "",
      isVerified: u?.isVerified || false,
      likesCount: likes.length,
      commentsCount: cms.length,
      sharesCount: shares.length,
      isLiked: likes.some(l => l.userId === activeUserId)
    };
  });

  // Sort descending by date
  viewablePosts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(viewablePosts);
});

// Create Post with Advanced Gemini Content Moderation!
app.post("/api/feed/posts", async (req, res) => {
  try {
    const { userId, content, mediaType, mediaUrl, visibility } = req.body;

    if (!userId || !content) {
      return res.status(400).json({ error: "Post context and text content is required." });
    }

    const u = db.users.find(user => user.id === userId);
    if (!u) return res.status(404).json({ error: "User context not found." });

    // Validate Content with standard AI evaluation policies!
    const moderation = await moderateContent(content, "post");
    if (moderation.isOffensive || moderation.isSpam) {
      return res.status(400).json({ 
        error: "Post review failed verification guidelines. Content contains prohibited or artificial terms.",
        reason: moderation.reason
      });
    }

    const newPost: Post = {
      id: `post-${Date.now()}`,
      userId,
      content,
      mediaType: mediaType || 'text',
      mediaUrl,
      visibility: visibility || 'public',
      createdAt: new Date().toISOString()
    };

    db.posts.push(newPost);
    db.save();

    res.json({ success: true, post: newPost });
  } catch (err) {
    console.error("Create Post Error:", err);
    res.status(500).json({ error: "Failed to broadcast post." });
  }
});

app.post("/api/feed/posts/:postId/like", (req, res) => {
  const { userId } = req.body;
  const postId = req.params.postId;

  const existingLike = db.post_likes.findIndex(l => l.postId === postId && l.userId === userId);
  
  if (existingLike !== -1) {
    // Unlike
    db.post_likes.splice(existingLike, 1);
    db.save();
    return res.json({ success: true, isLiked: false });
  } else {
    // Like
    db.post_likes.push({
      id: `like-${Date.now()}`,
      postId,
      userId,
      createdAt: new Date().toISOString()
    });
    db.save();

    // Trigger Notification for author
    const p = db.posts.find(post => post.id === postId);
    const me = db.users.find(usr => usr.id === userId);
    if (p && p.userId !== userId) {
      createNotification(
        p.userId,
        userId,
        "post_like",
        postId,
        `${me?.fullname || "Someone"} liked your post.`
      );
    }

    return res.json({ success: true, isLiked: true });
  }
});

app.get("/api/feed/posts/:postId/comments", (req, res) => {
  const postId = req.params.postId;
  const comments = db.post_comments.filter(c => c.postId === postId).map(c => {
    const u = db.users.find(usr => usr.id === c.userId);
    const pr = db.profiles.find(prof => prof.userId === c.userId);
    return {
      ...c,
      fullname: u?.fullname || "Deleted User",
      username: u?.username || "deleted",
      photo: pr?.photo || ""
    };
  });

  // Sort chronological ascending
  comments.sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  res.json(comments);
});

app.post("/api/feed/posts/:postId/comment", async (req, res) => {
  const { userId, comment, parentId } = req.body;
  const postId = req.params.postId;

  if (!comment || !comment.trim()) {
    return res.status(400).json({ error: "Comment text cannot be empty." });
  }

  // Artificial filter for comment content
  const m = await moderateContent(comment, "chat");
  if (m.isOffensive) {
    return res.status(400).json({ error: "Safety Alert: Comment contains flagged vocabulary." });
  }

  const newComment = {
    id: `com-${Date.now()}`,
    postId,
    userId,
    comment,
    parentId,
    createdAt: new Date().toISOString()
  };

  db.post_comments.push(newComment);
  db.save();

  // Notify original post creator
  const p = db.posts.find(post => post.id === postId);
  const me = db.users.find(usr => usr.id === userId);
  if (p && p.userId !== userId) {
    createNotification(
      p.userId,
      userId,
      "post_comment",
      postId,
      `${me?.fullname || "Someone"} commented on your post: "${comment.substr(0, 30)}..."`
    );
  }

  res.json({ success: true, comment: newComment });
});

app.post("/api/feed/posts/:postId/share", (req, res) => {
  const { userId } = req.body;
  const postId = req.params.postId;

  db.post_shares.push({
    id: `sh-${Date.now()}`,
    postId,
    userId,
    createdAt: new Date().toISOString()
  });
  db.save();

  res.json({ success: true });
});

/* ==========================================================================
   REAL-TIME CHAT & GROUPS API
   ========================================================================== */

// Chats lists - approved friendships only!
app.get("/api/chat/active", (req, res) => {
  const activeUserId = req.query.activeUserId as string;

  // Filter friendships
  const activeFriendships = db.friendships.filter(f => f.user1Id === activeUserId || f.user2Id === activeUserId);

  const roomsList = activeFriendships.map(f => {
    const opponentId = f.user1Id === activeUserId ? f.user2Id : f.user1Id;
    const opponent = db.users.find(u => u.id === opponentId);
    const oppProfile = db.profiles.find(p => p.userId === opponentId);

    // Find active chat channel
    let chatChannel = db.chats.find(c => 
      (c.user1Id === activeUserId && c.user2Id === opponentId) ||
      (c.user1Id === opponentId && c.user2Id === activeUserId)
    );

    if (!chatChannel) {
      // Create chat channel automatically if it doesn't exist
      chatChannel = {
        id: `chat-${activeUserId}-${opponentId}`,
        user1Id: activeUserId,
        user2Id: opponentId,
        lastMessageAt: f.createdAt,
        createdAt: new Date().toISOString()
      };
      db.chats.push(chatChannel);
      db.save();
    }

    // Get messages
    const msgs = db.messages.filter(m => m.chatId === chatChannel!.id);
    const lastMsg = msgs[msgs.length - 1];
    const unreadCount = msgs.filter(m => m.senderId === opponentId && !m.isRead).length;

    return {
      chatId: chatChannel.id,
      friendId: opponentId,
      fullname: opponent?.fullname || "Unknown User",
      username: opponent?.username || "unknown",
      photo: oppProfile?.photo || "",
      isVerified: opponent?.isVerified || false,
      lastMessage: lastMsg ? lastMsg.content : "No messages yet",
      lastMediaType: lastMsg ? lastMsg.mediaType : undefined,
      lastMessageAt: lastMsg ? lastMsg.createdAt : chatChannel.lastMessageAt,
      unreadCount,
      onlineStatus: Math.random() > 0.45 ? 'online' : 'offline', // simulated live state
    };
  });

  // Sort descending by latest messages
  roomsList.sort((a,b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  res.json(roomsList);
});

app.get("/api/chat/messages/:chatId", (req, res) => {
  const chatId = req.params.chatId;
  const messages = db.messages.filter(m => m.chatId === chatId);
  
  // Set messages to read automatically
  const activeUserId = req.query.activeUserId as string;
  let updated = false;
  for (const m of messages) {
    if (m.senderId !== activeUserId && !m.isRead) {
      m.isRead = true;
      m.isSeen = true;
      updated = true;
    }
  }
  if (updated) db.save();

  messages.sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  res.json(messages);
});

// Send Chat message
app.post("/api/chat/messages", async (req, res) => {
  const { chatId, senderId, content, mediaType, mediaUrl } = req.body;

  if (!chatId || !senderId || !content) {
    return res.status(400).json({ error: "Missing required chat packet fields." });
  }

  // Double check friendship safety rules: Chats only permitted between approved friends!
  const chatKey = db.chats.find(c => c.id === chatId);
  if (!chatKey) return res.status(404).json({ error: "Active dialog does not exist." });

  const opponentId = chatKey.user1Id === senderId ? chatKey.user2Id : chatKey.user1Id;
  const isFriend = db.friendships.some(f => 
    (f.user1Id === senderId && f.user2Id === opponentId) ||
    (f.user1Id === opponentId && f.user2Id === senderId)
  );
  if (!isFriend) {
    return res.status(403).json({ error: "Platform Safety Constraint: You must be accepted friends to chat." });
  }

  // Moderate secure communication
  const modResult = await moderateContent(content, "chat");
  if (modResult.isOffensive) {
    return res.status(400).json({ error: "Platform filter blocked: Message contains offensive terms." });
  }

  const newMsg: Message = {
    id: `msg-${Date.now()}`,
    chatId,
    senderId,
    content,
    mediaType: mediaType || 'text',
    mediaUrl,
    isRead: false,
    isSeen: false,
    createdAt: new Date().toISOString()
  };

  db.messages.push(newMsg);
  chatKey.lastMessageAt = newMsg.createdAt;
  db.save();

  // Send real-time ws
  sendToUser(opponentId, {
    type: "new_message",
    data: newMsg
  });

  res.json({ success: true, message: newMsg });
});

// Edit Message
app.put("/api/chat/messages/:messageId", (req, res) => {
  const messageId = req.params.messageId;
  const { content, userId } = req.body;

  const msg = db.messages.find(m => m.id === messageId);
  if (!msg) return res.status(404).json({ error: "Message not found" });
  if (msg.senderId !== userId) return res.status(403).json({ error: "Unauthorized." });

  msg.content = content + " (edited)";
  db.save();

  // Inform recipient of change
  const chatKey = db.chats.find(c => c.id === msg.chatId);
  if (chatKey) {
    const opponentId = chatKey.user1Id === userId ? chatKey.user2Id : chatKey.user1Id;
    sendToUser(opponentId, {
      type: "message_edited",
      data: msg
    });
  }

  res.json({ success: true, message: msg });
});

// Delete Message
app.delete("/api/chat/messages/:messageId", (req, res) => {
  const messageId = req.params.messageId;
  const userId = req.query.userId as string;

  const index = db.messages.findIndex(m => m.id === messageId);
  if (index === -1) return res.status(404).json({ error: "Message not found" });
  
  const msg = db.messages[index];
  if (msg.senderId !== userId) return res.status(403).json({ error: "Unauthorized" });

  db.messages.splice(index, 1);
  db.save();

  // Inform recipient
  const chatKey = db.chats.find(c => c.id === msg.chatId);
  if (chatKey) {
    const opponentId = chatKey.user1Id === userId ? chatKey.user2Id : chatKey.user1Id;
    sendToUser(opponentId, {
      type: "message_deleted",
      data: { messageId, chatId: msg.chatId }
    });
  }

  res.json({ success: true });
});

/* ==========================================================================
   GROUP CHATS API
   ========================================================================== */

app.get("/api/groups", (req, res) => {
  const activeUserId = req.query.activeUserId as string;
  const joins = db.group_members.filter(m => m.userId === activeUserId);
  
  const result = joins.map(j => {
    const g = db.groups.find(group => group.id === j.groupId);
    const mems = db.group_members.filter(m => m.groupId === j.groupId);
    return {
      ...g,
      membersCount: mems.length,
      role: j.role
    };
  }).filter(g => g.id !== undefined);

  res.json(result);
});

app.post("/api/groups", (req, res) => {
  const { name, description, avatar, creatorId, friendIds } = req.body;

  if (!name || !creatorId) {
    return res.status(400).json({ error: "Group name and creatorId are required." });
  }

  const groupId = `grp-${Date.now()}`;
  const newGroup = {
    id: groupId,
    name,
    description: description || "Welcome to our group community!",
    avatar: avatar || "https://images.unsplash.com/photo-1582213782179-e0d53f98f2ca?auto=format&fit=crop&q=80&w=150",
    creatorId,
    createdAt: new Date().toISOString()
  };

  db.groups.push(newGroup);

  // Add Admin member
  db.group_members.push({
    id: `gm-${Date.now()}-adm`,
    groupId,
    userId: creatorId,
    role: "admin",
    joinedAt: new Date().toISOString()
  });

  // Add invited friends member
  if (friendIds && Array.isArray(friendIds)) {
    for (const fId of friendIds) {
      db.group_members.push({
        id: `gm-${Date.now()}-${fId}`,
        groupId,
        userId: fId,
        role: "member",
        joinedAt: new Date().toISOString()
      });

      // Send real-time notification
      const creator = db.users.find(u => u.id === creatorId);
      createNotification(
        fId,
        creatorId,
        "group_invite",
        groupId,
        `${creator?.fullname || "Someone"} invited you to join the group "${name}".`
      );
    }
  }

  db.save();
  res.json({ success: true, group: newGroup });
});

app.get("/api/groups/:groupId/messages", (req, res) => {
  const groupId = req.params.groupId;
  const messages = db.group_messages.filter(m => m.groupId === groupId);
  
  const formatted = messages.map(m => {
    const u = db.users.find(usr => usr.id === m.senderId);
    const pr = db.profiles.find(prof => prof.userId === m.senderId);
    return {
      ...m,
      fullname: u?.fullname || "Unknown User",
      username: u?.username || "user",
      photo: pr?.photo || ""
    };
  });

  formatted.sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  res.json(formatted);
});

app.post("/api/groups/:groupId/messages", (req, res) => {
  const groupId = req.params.groupId;
  const { senderId, content, mediaType, mediaUrl } = req.body;

  const isMember = db.group_members.some(m => m.groupId === groupId && m.userId === senderId);
  if (!isMember) {
    return res.status(403).json({ error: "You are not an active member of this group." });
  }

  const newGMsg = {
    id: `gmsg-${Date.now()}`,
    groupId,
    senderId,
    content,
    mediaType: mediaType || 'text',
    mediaUrl,
    reactions: {},
    isReadBy: [senderId],
    createdAt: new Date().toISOString()
  };

  db.group_messages.push(newGMsg);
  db.save();

  // Distribute to all other members in group
  const members = db.group_members.filter(m => m.groupId === groupId && m.userId !== senderId);
  for (const m of members) {
    sendToUser(m.userId, {
      type: "new_group_message",
      data: {
        ...newGMsg,
        fullname: db.users.find(u => u.id === senderId)?.fullname || "Unknown",
        photo: db.profiles.find(p => p.userId === senderId)?.photo || ""
      }
    });
  }

  res.json({ success: true, message: newGMsg });
});

/* ==========================================================================
   REAL-TIME NOTIFICATIONS API
   ========================================================================== */

app.get("/api/notifications", (req, res) => {
  const userId = req.query.userId as string;
  const notifs = db.notifications.filter(n => n.userId === userId);
  
  const list = notifs.map(n => {
    const sender = db.users.find(u => u.id === n.senderId);
    const photo = db.profiles.find(p => p.userId === n.senderId)?.photo || "";
    return {
      ...n,
      senderName: sender?.fullname || "System Alert",
      senderPhoto: photo
    };
  });

  list.sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(list);
});

app.post("/api/notifications/:notificationId/read", (req, res) => {
  const notifId = req.params.notificationId;
  const n = db.notifications.find(not => not.id === notifId);
  if (n) {
    n.isRead = true;
    db.save();
  }
  res.json({ success: true });
});

/* ==========================================================================
   MODERATOR & SAFETY REPORTS API
   ========================================================================== */

app.post("/api/reports", (req, res) => {
  const { reporterId, reportedUserId, reportedPostId, reason } = req.body;
  if (!reason) return res.status(400).json({ error: "Report category/reason is mandated." });

  const rep = {
    id: `rep-${Date.now()}`,
    reporterId,
    reportedUserId,
    reportedPostId,
    reason,
    status: "pending" as const,
    createdAt: new Date().toISOString()
  };

  db.reports.push(rep);
  db.save();

  res.json({ success: true, message: "Thank you. Your ticket has been recorded for expert moderator review." });
});

/* ==========================================================================
   ADMIN PANEL MODULE API
   ========================================================================== */

// Auth gate helper (verify isAdmin)
function verifyAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const adminId = req.headers["x-admin-id"] as string;
  const usr = db.users.find(u => u.id === adminId);
  if (usr && usr.isAdmin) {
    next();
  } else {
    res.status(403).json({ error: "Access forbidden. Developer or Administrator clearance needed." });
  }
}

app.get("/api/admin/dashboard", verifyAdmin, (req, res) => {
  res.json({
    totalUsers: db.users.length,
    activeUsers: db.users.filter(u => !u.isBanned).length,
    onlineUsers: Math.floor(Math.random() * 5) + 3, // dynamic virtual online clients stat
    postsCount: db.posts.length,
    chatsCount: db.chats.length,
    groupsCount: db.groups.length,
    reportsCount: db.reports.filter(r => r.status === "pending").length,
  });
});

app.get("/api/admin/users", verifyAdmin, (req, res) => {
  const list = db.users.map(u => {
    const p = db.profiles.find(prof => prof.userId === u.id);
    return {
      id: u.id,
      fullname: u.fullname,
      username: u.username,
      email: u.email,
      gender: u.gender,
      city: u.city,
      isVerified: u.isVerified,
      isBanned: u.isBanned,
      isSuspended: u.isSuspended,
      isAdmin: u.isAdmin,
      photo: p?.photo || ""
    };
  });
  res.json(list);
});

app.post("/api/admin/users/:userId/action", verifyAdmin, (req, res) => {
  const targetId = req.params.userId;
  const { action } = req.body; // "ban" | "unban" | "suspend" | "verify" | "promote"

  const u = db.users.find(usr => usr.id === targetId);
  if (!u) return res.status(404).json({ error: "Target profile not found." });

  if (action === "ban") {
    u.isBanned = true;
  } else if (action === "unban") {
    u.isBanned = false;
    u.isSuspended = false;
  } else if (action === "suspend") {
    u.isSuspended = true;
  } else if (action === "verify") {
    u.isVerified = true;
  } else if (action === "promote") {
    u.isAdmin = true;
  }

  db.save();
  res.json({ success: true, message: `Account setting updated to ${action}.` });
});

app.get("/api/admin/reports", verifyAdmin, (req, res) => {
  const list = db.reports.map(r => {
    const reporter = db.users.find(u => u.id === r.reporterId);
    let targetDetails = "";
    if (r.reportedUserId) {
      const targetUsr = db.users.find(u => u.id === r.reportedUserId);
      targetDetails = `Profile: ${targetUsr?.fullname} (@${targetUsr?.username})`;
    } else if (r.reportedPostId) {
      const targetPost = db.posts.find(p => p.id === r.reportedPostId);
      targetDetails = `Post: "${targetPost?.content.substring(0, 30)}..."`;
    }

    return {
      ...r,
      reporterName: reporter?.fullname || "Unknown Reporter",
      targetDetails
    };
  });
  res.json(list);
});

app.post("/api/admin/reports/:reportId/resolve", verifyAdmin, (req, res) => {
  const r = db.reports.find(rep => rep.id === req.params.reportId);
  if (r) {
    r.status = "resolved";
    db.save();
  }
  res.json({ success: true });
});

app.delete("/api/admin/posts/:postId", verifyAdmin, (req, res) => {
  const pid = req.params.postId;
  db.data.posts = db.posts.filter(p => p.id !== pid);
  db.data.post_comments = db.post_comments.filter(c => c.postId !== pid);
  db.data.post_likes = db.post_likes.filter(l => l.postId !== pid);
  db.save();
  res.json({ success: true });
});

/* ==========================================================================
   VITE & STATIC SERVER COUPLING
   ========================================================================== */

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    // Development Environment: create vite server in middlewareMode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production Assets: Host statically from built dist
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = http.createServer(app);

  // Setup Live WebSocket layer
  setupWebSocket(server);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[Social Engine Server] Running at: http://localhost:${PORT}`);
  });
}

startServer();
