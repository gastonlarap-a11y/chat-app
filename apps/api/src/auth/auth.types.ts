/** Attached to the request (REST) or socket.data (WS) after JWT verification. */
export interface AuthUser {
  userId: string;
}

export interface SessionPayload {
  sub: string;
}
