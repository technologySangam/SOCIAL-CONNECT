/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface User {
  id: string;
  fullname: string;
  username: string;
  email: string;
  password?: string; // Hashed on the server, hidden from client
  dateOfBirth: string;
  gender: string;
  interestedIn: string;
  country: string;
  state: string;
  city: string;
  isVerified: boolean;
  isBanned: boolean;
  isSuspended: boolean;
  isAdmin: boolean;
  theme?: 'light' | 'dark';
  verificationCode?: string;
}

export interface Profile {
  id: string;
  userId: string;
  photo: string;
  coverPhoto: string;
  bio: string;
  interests: string[];
  socialLinks: {
    instagram?: string;
    twitter?: string;
    github?: string;
    website?: string;
  };
}

export interface UserLocation {
  id: string;
  userId: string;
  latitude: number;
  longitude: number;
  updatedAt: string;
}

export interface Friendship {
  id: string;
  user1Id: string;
  user2Id: string;
  createdAt: string;
}

export interface FriendRequest {
  id: string;
  senderId: string;
  receiverId: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface BlockedUser {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

export interface Post {
  id: string;
  userId: string;
  content: string;
  mediaType: 'text' | 'image' | 'video' | 'gif';
  mediaUrl?: string;
  visibility: 'public' | 'friends' | 'private';
  createdAt: string;
  likesCount?: number;
  commentsCount?: number;
  sharesCount?: number;
}

export interface PostLike {
  id: string;
  postId: string;
  userId: string;
  createdAt: string;
}

export interface Comment {
  id: string;
  postId: string;
  userId: string;
  comment: string;
  parentId?: string; // Support for nested comments
  createdAt: string;
}

export interface PostShare {
  id: string;
  postId: string;
  userId: string;
  createdAt: string;
}

export interface Chat {
  id: string;
  user1Id: string;
  user2Id: string;
  lastMessageAt: string;
  createdAt: string;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  mediaType: 'text' | 'image' | 'video' | 'file' | 'audio';
  mediaUrl?: string;
  isRead: boolean;
  isSeen: boolean;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  avatar: string;
  creatorId: string;
  createdAt: string;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  role: 'admin' | 'member';
  joinedAt: string;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  content: string;
  mediaType: 'text' | 'image' | 'video' | 'file' | 'audio';
  mediaUrl?: string;
  reactions: Record<string, string[]>; // emoji -> array of userIds
  isReadBy: string[]; // array of userIds who read it
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;        // recipient of notification
  senderId: string;      // initiator of notification
  type: 'friend_request' | 'friend_accept' | 'new_message' | 'group_invite' | 'post_like' | 'post_comment' | 'post_share';
  relatedId: string;     // related entity ID (post, friendship, message, group)
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Report {
  id: string;
  reporterId: string;
  reportedUserId?: string;
  reportedPostId?: string;
  reason: string;
  status: 'pending' | 'resolved';
  createdAt: string;
}

// Client UI helper types (joined data)
export interface DiscoveryUser {
  id: string;
  fullname: string;
  username: string;
  gender: string;
  interestedIn: string;
  city: string;
  photo: string;
  coverPhoto: string;
  bio: string;
  interests: string[];
  distance: number; // calculated in KM
  onlineStatus: 'online' | 'offline';
  lastActive: string;
  age: number;
  mutualInterests: string[];
  isVerified: boolean;
  isFriend: boolean;
  isPendingOutgoing: boolean;
  isPendingIncoming: boolean;
  socialLinks: Record<string, string>;
}
