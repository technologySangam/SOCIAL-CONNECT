import fs from "fs";
import path from "path";
import crypto from "crypto";
import { 
  User, Profile, UserLocation, Friendship, FriendRequest, BlockedUser,
  Post, PostLike, Comment, PostShare, Chat, Message, Group, GroupMember,
  GroupMessage, Notification, Report 
} from "../src/types";

import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc } from "firebase/firestore";
import { getStorage, ref, uploadString, getDownloadURL } from "firebase/storage";

const DB_FILE = path.join(process.cwd(), "db.json");
const CONFIG_FILE = path.join(process.cwd(), "firebase-applet-config.json");

let firebaseApp: any = null;
export let firestoreDb: any = null;
export let firebaseStorage: any = null;

// Initialize Firebase if configuration exists
function initFirebase() {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const config = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
      firebaseApp = initializeApp(config);
      firestoreDb = getFirestore(firebaseApp, config.firestoreDatabaseId);
      firebaseStorage = getStorage(firebaseApp);
      console.log("Firebase services successfully initialized on server.");
    } catch (err) {
      console.error("Firebase initialization failed:", err);
    }
  }
}

initFirebase();

// Upload base64 strings to Firebase Storage
export async function uploadBase64File(base64Data: string, filename: string): Promise<string | null> {
  if (!firebaseStorage) {
    console.warn("Firebase Storage is not initialized.");
    return null;
  }
  try {
    let pureBase64 = base64Data;
    if (base64Data.includes(";base64,")) {
      const parts = base64Data.split(";base64,");
      pureBase64 = parts[1];
    }
    const storageRef = ref(firebaseStorage, `uploads/${Date.now()}-${filename}`);
    await uploadString(storageRef, pureBase64, "base64");
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl;
  } catch (err) {
    console.error("Error uploading to Firebase Storage:", err);
    return null;
  }
}

interface DatabaseSchema {
  users: User[];
  profiles: Profile[];
  user_locations: UserLocation[];
  friendships: Friendship[];
  friend_requests: FriendRequest[];
  blocked_users: BlockedUser[];
  posts: Post[];
  post_likes: PostLike[];
  post_comments: Comment[];
  post_shares: PostShare[];
  chats: Chat[];
  messages: Message[];
  groups: Group[];
  group_members: GroupMember[];
  group_messages: GroupMessage[];
  notifications: Notification[];
  reports: Report[];
}

const emptyDb: DatabaseSchema = {
  users: [],
  profiles: [],
  user_locations: [],
  friendships: [],
  friend_requests: [],
  blocked_users: [],
  posts: [],
  post_likes: [],
  post_comments: [],
  post_shares: [],
  chats: [],
  messages: [],
  groups: [],
  group_members: [],
  group_messages: [],
  notifications: [],
  reports: [],
};

export function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

class FlatFileDb {
  public data: DatabaseSchema = emptyDb;
  private wasWatchInitialized = false;

  constructor() {
    this.load();
    
    // Connect & load from Firestore if config is present, otherwise watch
    if (firestoreDb) {
      this.loadFromFirestore().then(() => {
        this.watchConfig();
      });
    } else {
      this.watchConfig();
    }
  }

  private watchConfig() {
    if (this.wasWatchInitialized) return;
    this.wasWatchInitialized = true;

    const interval = setInterval(() => {
      if (!firestoreDb && fs.existsSync(CONFIG_FILE)) {
        try {
          const config = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
          firebaseApp = initializeApp(config);
          firestoreDb = getFirestore(firebaseApp, config.firestoreDatabaseId);
          firebaseStorage = getStorage(firebaseApp);
          console.log("Firebase dynamically initialized on backend.");
          this.loadFromFirestore();
          clearInterval(interval);
        } catch (e) {
          console.error("Dynamic Firebase initialization error:", e);
        }
      }
    }, 5000);
  }

  private async loadFromFirestore() {
    if (!firestoreDb) return;
    try {
      console.log("Loading database cache from Firestore...");
      const collections = [
        "users", "profiles", "user_locations", "friendships", "friend_requests",
        "blocked_users", "posts", "post_likes", "post_comments", "post_shares",
        "chats", "messages", "groups", "group_members", "group_messages",
        "notifications", "reports"
      ];
      
      let gotData = false;
      const newData: any = {};

      for (const colName of collections) {
        const colRef = collection(firestoreDb, colName);
        const snapshot = await getDocs(colRef);
        newData[colName] = [];
        snapshot.forEach(docSnap => {
          newData[colName].push(docSnap.data());
        });
        if (newData[colName].length > 0) {
          gotData = true;
        }
      }

      if (gotData) {
        this.data = newData as DatabaseSchema;
        // Ensure all collections exist
        for (const key of Object.keys(emptyDb)) {
          if (!this.data[key as keyof DatabaseSchema]) {
            (this.data as any)[key] = [];
          }
        }
        console.log("Database successfully synchronized from Firestore!");
        fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), "utf-8");
      } else {
        console.log("Firestore is empty. Uploading seeded data from local DB...");
        await this.syncToFirestore();
      }
    } catch (err) {
      console.error("Error loading cache from Firestore:", err);
    }
  }

  private async syncToFirestore() {
    if (!firestoreDb) return;
    try {
      console.log("Syncing database to Firestore...");
      const collections = [
        "users", "profiles", "user_locations", "friendships", "friend_requests",
        "blocked_users", "posts", "post_likes", "post_comments", "post_shares",
        "chats", "messages", "groups", "group_members", "group_messages",
        "notifications", "reports"
      ];

      for (const colName of collections) {
        const inMemory = this.data[colName as keyof DatabaseSchema] || [];
        const inMemoryIds = new Set(inMemory.map((item: any) => String(item.id)));

        // 1. Upload/Update any item that is in-memory
        for (const item of inMemory as any[]) {
          if (item && item.id) {
            const docRef = doc(firestoreDb, colName, String(item.id));
            await setDoc(docRef, item, { merge: true });
          }
        }

        // 2. Fetch IDs currently stored in Firestore and delete if removed from in-memory
        const colRef = collection(firestoreDb, colName);
        const snapshot = await getDocs(colRef);
        for (const fsDoc of snapshot.docs) {
          const fsId = fsDoc.id;
          if (!inMemoryIds.has(fsId)) {
            const docRef = doc(firestoreDb, colName, fsId);
            await deleteDoc(docRef);
            console.log(`Deleted deprecated document ${fsId} from Firestore collection ${colName}`);
          }
        }
      }
      console.log("Firestore sync completed successfully.");
    } catch (err) {
      console.error("Error syncing to Firestore:", err);
    }
  }

  private load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf-8");
        this.data = JSON.parse(raw);
        // Ensure all collections exist
        for (const key of Object.keys(emptyDb)) {
          if (!this.data[key as keyof DatabaseSchema]) {
            (this.data as any)[key] = [];
          }
        }
      } else {
        this.data = emptyDb;
        this.seed();
        this.save();
      }
    } catch (e) {
      console.error("Database load error, resetting:", e);
      this.data = emptyDb;
      this.seed();
      this.save();
    }
  }

  public save() {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), "utf-8");
      
      // Background sync to Firestore if running
      if (firestoreDb) {
        this.syncToFirestore().catch(e => {
          console.error("Background sync to Firestore failed:", e);
        });
      }
    } catch (e) {
      console.error("Database save error:", e);
    }
  }

  // Get collections
  get users() { return this.data.users; }
  get profiles() { return this.data.profiles; }
  get user_locations() { return this.data.user_locations; }
  get friendships() { return this.data.friendships; }
  get friend_requests() { return this.data.friend_requests; }
  get blocked_users() { return this.data.blocked_users; }
  get posts() { return this.data.posts; }
  get post_likes() { return this.data.post_likes; }
  get post_comments() { return this.data.post_comments; }
  get post_shares() { return this.data.post_shares; }
  get chats() { return this.data.chats; }
  get messages() { return this.data.messages; }
  get groups() { return this.data.groups; }
  get group_members() { return this.data.group_members; }
  get group_messages() { return this.data.group_messages; }
  get notifications() { return this.data.notifications; }
  get reports() { return this.data.reports; }

  private seed() {
    console.log("Seeding Database...");
    
    // Seed standard admin user
    const adminId = "admin-123";
    this.data.users.push({
      id: adminId,
      fullname: "System Administrator",
      username: "admin",
      email: "admin@community.com",
      password: hashPassword("admin"),
      dateOfBirth: "1990-01-01",
      gender: "Male",
      interestedIn: "Both",
      country: "United States",
      state: "California",
      city: "San Francisco",
      isVerified: true,
      isBanned: false,
      isSuspended: false,
      isAdmin: true,
    });

    this.data.profiles.push({
      id: "p-admin",
      userId: adminId,
      photo: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200",
      coverPhoto: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=600",
      bio: "Platform moderator and developer.",
      interests: ["Tech", "Coding", "Art"],
      socialLinks: { github: "github.com/admin" }
    });

    this.data.user_locations.push({
      id: "l-admin",
      userId: adminId,
      latitude: 37.7749,
      longitude: -122.4194,
      updatedAt: new Date().toISOString()
    });

    // Seed 10 realistic users in San Francisco area for Nearby Discovery
    const seedPeople = [
      {
        id: "usr-alex",
        fullname: "Alex Rivera",
        username: "alex_creative",
        email: "alex@test.com",
        gender: "Male",
        interestedIn: "Girls",
        dob: "1998-05-15",
        city: "San Francisco",
        lat: 37.7651,
        lng: -122.4431,
        photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=650",
        bio: "Photographer & travel enthusiast. Let's explore local viewpoints!",
        interests: ["Photography", "Travel", "Art", "Hiking"],
        verified: true,
        isBanned: false
      },
      {
        id: "usr-chloe",
        fullname: "Chloe Bennett",
        username: "chloe_b",
        email: "chloe@test.com",
        gender: "Female",
        interestedIn: "Boys",
        dob: "2000-11-20",
        city: "Oakland", // ~12 km away
        lat: 37.8044,
        lng: -122.2711,
        photo: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&q=80&w=650",
        bio: "Fitness trainer, foodie, and dog lover. Looking for weekend morning runs!",
        interests: ["Fitness", "Cooking", "Travel", "Hiking"],
        verified: true,
        isBanned: false
      },
      {
        id: "usr-marcus",
        fullname: "Marcus Chen",
        username: "marcus_dev",
        email: "marcus@test.com",
        gender: "Male",
        interestedIn: "Girls",
        dob: "1995-03-09",
        city: "San Francisco",
        lat: 37.7858,
        lng: -122.4064,
        photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&q=80&w=650",
        bio: "Software developer & game designer. Board games, craft beer, and chill vibes.",
        interests: ["Coding", "Gaming", "Art", "Music"],
        verified: false,
        isBanned: false
      },
      {
        id: "usr-sophia",
        fullname: "Sophia Martinez",
        username: "sophia_hks",
        email: "sophia@test.com",
        gender: "Female",
        interestedIn: "Boys",
        dob: "1997-08-12",
        city: "San Jose", // ~70 km away
        lat: 37.3382,
        lng: -121.8863,
        photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=650",
        bio: "Avid hiker. Always seeking high alpine lakes in the Sierra Nevada.",
        interests: ["Hiking", "Photography", "Travel", "Fitness"],
        verified: true,
        isBanned: false
      },
      {
        id: "usr-taylor",
        fullname: "Taylor Vance",
        username: "taylor_v",
        email: "taylor@test.com",
        gender: "Others",
        interestedIn: "Both",
        dob: "1999-07-25",
        city: "Berkeley", // ~20 km away
        lat: 37.8715,
        lng: -122.2730,
        photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1501854140801-50d01698950b?auto=format&fit=crop&q=80&w=650",
        bio: "Philosophy student, musician, indie rock guitarist. Let's record some jams!",
        interests: ["Music", "Art", "Reading", "Travel"],
        verified: false,
        isBanned: false
      },
      {
        id: "usr-emma",
        fullname: "Emma Larson",
        username: "emma_chef",
        email: "emma@test.com",
        gender: "Female",
        interestedIn: "Girls",
        dob: "1996-12-04",
        city: "San Francisco",
        lat: 37.7599,
        lng: -122.4348,
        photo: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&q=80&w=650",
        bio: "Culinary chef. Cooking runs in my veins. Looking for a cooking partner to trial new menus!",
        interests: ["Cooking", "Travel", "Music", "Fitness"],
        verified: true,
        isBanned: false
      },
      {
        id: "usr-daniel",
        fullname: "Daniel Wu",
        username: "dan_wu",
        email: "daniel@test.com",
        gender: "Male",
        interestedIn: "Both",
        dob: "1994-10-31",
        city: "Daly City", // ~10 km away
        lat: 37.6879,
        lng: -122.4702,
        photo: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?auto=format&fit=crop&q=80&w=650",
        bio: "Cinematographer, fitness geek, and PC gamer. Coffee enthusiast.",
        interests: ["Photography", "Gaming", "Fitness", "Travel"],
        verified: false,
        isBanned: false
      },
      {
        id: "usr-clara",
        fullname: "Clara Vance",
        username: "clara_reads",
        email: "clara@test.com",
        gender: "Female",
        interestedIn: "Both",
        dob: "1998-02-14",
        city: "San Francisco",
        lat: 37.7780,
        lng: -122.4120,
        photo: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&q=80&w=250",
        cover: "https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?auto=format&fit=crop&q=80&w=650",
        bio: "Book reviewer, copywriter, espresso drinker, museum curator.",
        interests: ["Reading", "Art", "Travel", "Cooking"],
        verified: true,
        isBanned: false
      }
    ];

    for (const p of seedPeople) {
      this.data.users.push({
        id: p.id,
        fullname: p.fullname,
        username: p.username,
        email: p.email,
        password: hashPassword("password123"),
        dateOfBirth: p.dob,
        gender: p.gender,
        interestedIn: p.interestedIn,
        country: "United States",
        state: "California",
        city: p.city,
        isVerified: true,
        isBanned: p.isBanned,
        isSuspended: false,
        isAdmin: false,
      });

      this.data.profiles.push({
        id: `p-${p.id}`,
        userId: p.id,
        photo: p.photo,
        coverPhoto: p.cover,
        bio: p.bio,
        interests: p.interests,
        socialLinks: { instagram: `@${p.username}`, twitter: `@${p.username}` }
      });

      this.data.user_locations.push({
        id: `l-${p.id}`,
        userId: p.id,
        latitude: p.lat,
        longitude: p.lng,
        updatedAt: new Date().toISOString()
      });
    }

    // Seed some friendships
    this.data.friendships.push({
      id: "friendship-1",
      user1Id: "usr-alex",
      user2Id: "usr-chloe",
      createdAt: new Date().toISOString()
    });

    this.data.friendships.push({
      id: "friendship-2",
      user1Id: "usr-alex",
      user2Id: "usr-marcus",
      createdAt: new Date().toISOString()
    });

    // Seed some friend requests
    this.data.friend_requests.push({
      id: "req-1",
      senderId: "usr-taylor",
      receiverId: "usr-alex",
      status: "pending",
      createdAt: new Date().toISOString()
    });

    // Seed Chat messages for standard friendships
    const chat1Id = "chat-alex-chloe";
    this.data.chats.push({
      id: chat1Id,
      user1Id: "usr-alex",
      user2Id: "usr-chloe",
      lastMessageAt: new Date().toISOString(),
      createdAt: new Date().toISOString()
    });

    this.data.messages.push({
      id: "msg-1",
      chatId: chat1Id,
      senderId: "usr-alex",
      content: "Hey Chloe! Did you find any good running trails in Piedmont?",
      mediaType: "text",
      isRead: true,
      isSeen: true,
      createdAt: new Date(Date.now() - 3600000).toISOString()
    });

    this.data.messages.push({
      id: "msg-2",
      chatId: chat1Id,
      senderId: "usr-chloe",
      content: "Yes! Joaquin Miller Park has amazing redwood paths! Let's run there this Saturday?",
      mediaType: "text",
      isRead: true,
      isSeen: true,
      createdAt: new Date(Date.now() - 1800000).toISOString()
    });

    this.data.messages.push({
      id: "msg-3",
      chatId: chat1Id,
      senderId: "usr-alex",
      content: "Count me in! I'll bring my camera to take some morning shots of the redwoods.",
      mediaType: "text",
      isRead: false,
      isSeen: false,
      createdAt: new Date(Date.now() - 600000).toISOString()
    });

    // Seed posts
    this.data.posts.push({
      id: "post-1",
      userId: "usr-alex",
      content: "Just captured the Golden Gate Bridge wrapped in the iconic morning fog. Absolute magic! #SF #photography #nature",
      mediaType: "image",
      mediaUrl: "https://images.unsplash.com/photo-1506012787146-f92b2d7d6d96?auto=format&fit=crop&q=80&w=800",
      visibility: "public",
      createdAt: new Date(Date.now() - 2 * 3600000).toISOString()
    });

    this.data.posts.push({
      id: "post-2",
      userId: "usr-chloe",
      content: "Beat my personal record on the 10K this morning! Feeling super energized. Remember to stay hydrated friends! 💪✨",
      mediaType: "text",
      visibility: "public",
      createdAt: new Date(Date.now() - 5 * 3600000).toISOString()
    });

    this.data.posts.push({
      id: "post-3",
      userId: "usr-marcus",
      content: "Coding late tonight on the new indie game. Adding pixel art particle systems today. Check this mockup out!",
      mediaType: "image",
      mediaUrl: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&q=80&w=800",
      visibility: "friends",
      createdAt: new Date(Date.now() - 12 * 3600000).toISOString()
    });

    // Seed a few post comments & likes
    this.data.post_likes.push({
      id: "l-1",
      postId: "post-1",
      userId: "usr-chloe",
      createdAt: new Date().toISOString()
    });
    this.data.post_likes.push({
      id: "l-2",
      postId: "post-1",
      userId: "usr-marcus",
      createdAt: new Date().toISOString()
    });

    this.data.post_comments.push({
      id: "c-1",
      postId: "post-1",
      userId: "usr-chloe",
      comment: "This is breathtaking, Alex! The lighting is perfect.",
      createdAt: new Date().toISOString()
    });

    // Seed some groups
    const gID1 = "group-game";
    this.data.groups.push({
      id: gID1,
      name: "Bay Area Game Design & RPGs",
      description: "A community for game developers, board gamers, and RPG enthusiasts in SF and the East Bay area.",
      avatar: "https://images.unsplash.com/photo-1612287230202-1bf1d85d1bdf?auto=format&fit=crop&q=80&w=150",
      creatorId: "usr-marcus",
      createdAt: new Date().toISOString()
    });

    this.data.group_members.push({
      id: "gm-1",
      groupId: gID1,
      userId: "usr-marcus",
      role: "admin",
      joinedAt: new Date().toISOString()
    });

    this.data.group_members.push({
      id: "gm-2",
      groupId: gID1,
      userId: "usr-alex",
      role: "member",
      joinedAt: new Date().toISOString()
    });

    this.data.group_messages.push({
      id: "gmsg-1",
      groupId: gID1,
      senderId: "usr-marcus",
      content: "Hey everyone! Welcome to the group! We should host a board game night soon at the local café.",
      mediaType: "text",
      reactions: { "👋": ["usr-alex"] },
      isReadBy: ["usr-marcus", "usr-alex"],
      createdAt: new Date().toISOString()
    });
  }
}

export const db = new FlatFileDb();

