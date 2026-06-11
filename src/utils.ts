import { DiscoveryUser, User, Profile } from "./types";

// Get active API server URL safely
const API_BASE = "";

export async function apiCall(endpoint: string, method: string = "GET", body: any = null, adminId?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (adminId) {
    headers["x-admin-id"] = adminId;
  }

  const config: RequestInit = {
    method,
    headers,
  };

  if (body) {
    config.body = JSON.stringify(body);
  }

  const res = await fetch(`${API_BASE}${endpoint}`, config);
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Network response was not ok");
  }
  return res.json();
}

/**
 * Robust Client WebSocket connection manager
 */
export class ClientSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private userId: string;
  private reconnectTimer: any = null;
  private listeners: Set<(event: any) => void> = new Set();

  constructor(userId: string) {
    this.userId = userId;
    // Derive correct WS protocol based on window location
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    this.url = `${protocol}//${window.location.host}/ws`;
  }

  public connect() {
    if (this.ws) {
      this.close();
    }

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log("WebSocket client established");
        // Handshake auth
        this.emit("auth", { userId: this.userId });
      };

      this.ws.onmessage = (e) => {
        try {
          const packet = JSON.parse(e.data);
          for (const listener of this.listeners) {
            listener(packet);
          }
        } catch (err) {
          console.error("Error parsing WS packet:", err);
        }
      };

      this.ws.onclose = () => {
        console.log("WebSocket connection closed, retrying in 3s...");
        this.reconnectTimer = setTimeout(() => this.connect(), 3000);
      };

      this.ws.onerror = (err) => {
        console.error("WebSocket socket mistake:", err);
      };
    } catch (e) {
      console.error("Failed to connect WS:", e);
    }
  }

  public emit(type: string, data: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, data }));
    }
  }

  public addListener(cb: (event: any) => void) {
    this.listeners.add(cb);
  }

  public removeListener(cb: (event: any) => void) {
    this.listeners.delete(cb);
  }

  public close() {
    this.listeners.clear();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }
}
