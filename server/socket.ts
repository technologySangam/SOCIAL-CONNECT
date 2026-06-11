import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import { db } from "./db";
import { Message, GroupMessage, Notification } from "../src/types";

// Keep track of connected sockets by userId
export const userSockets = new Map<string, WebSocket>();

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    // Standard upgrade handler
    if (request.url?.startsWith("/ws") || request.url?.includes("socket")) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  wss.on("connection", (ws: WebSocket) => {
    let currentUserId: string | null = null;
    console.log("New WebSocket client connected");

    ws.on("message", (rawMessage) => {
      try {
        const payload = JSON.parse(rawMessage.toString());
        const { type, data } = payload;

        switch (type) {
          case "auth": {
            // Bind userId to the active socket
            const { userId } = data;
            if (userId) {
              currentUserId = userId;
              userSockets.set(userId, ws);
              // Set profile state of user to online in database
              const profile = db.profiles.find(p => p.userId === userId);
              if (profile) {
                // Update presence info dynamically
                // (We can store it in memory or update DB status)
              }
              // Broadcast to active clients that user is online
              sendToAll({
                type: "presence",
                data: { userId, status: "online", lastActive: new Date().toISOString() }
              });
              console.log(`User ${userId} authenticated via WebSocket`);
            }
            break;
          }

          case "typing": {
            const { recipientId, isTyping } = data;
            if (currentUserId && recipientId) {
              sendToUser(recipientId, {
                type: "typing",
                data: { senderId: currentUserId, isTyping }
              });
            }
            break;
          }

          case "group_typing": {
            const { groupId, isTyping } = data;
            if (currentUserId && groupId) {
              // Get all members of the group
              const members = db.group_members.filter(m => m.groupId === groupId && m.userId !== currentUserId);
              for (const member of members) {
                sendToUser(member.userId, {
                  type: "group_typing",
                  data: { groupId, senderId: currentUserId, isTyping }
                });
              }
            }
            break;
          }

          case "message_seen": {
            const { messageId, chatId, senderIdReceipt } = data;
            const msg = db.messages.find(m => m.id === messageId);
            if (msg) {
              msg.isSeen = true;
              msg.isRead = true;
              db.save();
              
              // Inform the original sender
              sendToUser(senderIdReceipt, {
                type: "message_seen",
                data: { messageId, chatId }
              });
            }
            break;
          }

          default:
            console.log("Unhandled WebSocket event type:", type);
        }
      } catch (err) {
        console.error("Error processing WebSocket message:", err);
      }
    });

    ws.on("close", () => {
      if (currentUserId) {
        userSockets.delete(currentUserId);
        const lastActive = new Date().toISOString();
        
        // Broadcast user offline
        sendToAll({
          type: "presence",
          data: { userId: currentUserId, status: "offline", lastActive }
        });
        console.log(`User ${currentUserId} disconnected from lock list`);
      }
    });

    ws.on("error", (err) => {
      console.error("WebSocket socket error:", err);
    });
  });

  return wss;
}

// Global utility helper to send event to specific user
export function sendToUser(userId: string, packet: { type: string; data: any }) {
  const socket = userSockets.get(userId);
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(packet));
    return true;
  }
  return false;
}

// Global utility to send to all connected clients
export function sendToAll(packet: { type: string; data: any }) {
  for (const [userId, socket] of userSockets.entries()) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(packet));
    }
  }
}
