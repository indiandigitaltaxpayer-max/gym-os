import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { MemberRequestError, readMember, refreshMember, revokeMember, type AuthorizedMemberRequest, type MemberProfile, type MemberSession } from "./member-api";

const sessionKey = "gym-growth-os.member-session";
const storeOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export function useMemberSession(origin: string | null) {
  const active = useRef<MemberSession | null>(null);
  const running = useRef(false);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const generation = useRef(0);
  const [member, setMember] = useState<MemberProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // Keep refresh rotation, pass replacement, and sign-out in order on this device.
  const enqueue = useCallback(<T,>(operation: () => Promise<T>) => {
    const result = pending.current.then(operation);
    pending.current = result.catch(() => {});
    return result;
  }, []);

  const perform = useCallback(async (operation: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await enqueue(operation);
    } catch (error) {
      setMessage(error instanceof MemberRequestError ? error.message : "Could not connect or save your session. Try again.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [enqueue]);

  const save = useCallback(async (next: MemberSession) => {
    if (!origin) return;
    try {
      await SecureStore.setItemAsync(sessionKey, JSON.stringify({ origin, refreshToken: next.refreshToken }), storeOptions);
    } catch (error) {
      await revokeMember(origin, next.refreshToken).catch(() => {});
      throw error;
    }
    active.current = next;
    setMember(next.member);
  }, [origin]);

  const clearExpired = useCallback(async () => {
    generation.current += 1;
    active.current = null;
    setMember(null);
    await SecureStore.deleteItemAsync(sessionKey, storeOptions);
    setMessage("Please sign in again.");
  }, []);

  const restore = useCallback(() => perform(async () => {
    if (!origin) return;
    const stored = await SecureStore.getItemAsync(sessionKey, storeOptions);
    if (!stored) return;
    const saved = JSON.parse(stored) as { origin?: string; refreshToken?: string };
    if (saved.origin !== origin || !saved.refreshToken) return;
    try {
      const current = active.current;
      if (current) {
        try {
          setMember(await readMember(origin, current.accessToken));
          return;
        } catch (error) {
          if (!(error instanceof MemberRequestError) || error.status !== 401) throw error;
        }
      }
      await save(await refreshMember(origin, saved.refreshToken));
    } catch (error) {
      if (!(error instanceof MemberRequestError) || error.status !== 401) throw error;
      await clearExpired();
    }
  }), [origin, perform, save, clearExpired]);

  useEffect(() => {
    void restore();
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active" && active.current) void restore();
    });
    return () => foreground.remove();
  }, [restore]);

  function start(request: () => Promise<MemberSession>, onSuccess: () => void) {
    return perform(async () => {
      await save(await request());
      generation.current += 1;
      onSuccess();
    });
  }

  function signOut() {
    return perform(async () => {
      const session = active.current;
      await SecureStore.deleteItemAsync(sessionKey, storeOptions);
      generation.current += 1;
      active.current = null;
      setMember(null);
      if (origin && session) {
        try {
          await revokeMember(origin, session.refreshToken);
        } catch {
          setMessage("Signed out on this phone. Gym Growth OS could not confirm server sign-out.");
        }
      }
    });
  }

  const requestMember: AuthorizedMemberRequest = useCallback((request) => {
    const accountGeneration = generation.current;
    return enqueue(async () => {
      const session = active.current;
      if (!origin || !session || accountGeneration !== generation.current) {
        throw new MemberRequestError(401, "Please sign in again.");
      }
      try {
        return await request(origin, session.accessToken);
      } catch (error) {
        if (!(error instanceof MemberRequestError) || error.status !== 401) throw error;
      }
      let next: MemberSession;
      try {
        next = await refreshMember(origin, session.refreshToken);
      } catch (error) {
        if (error instanceof MemberRequestError && error.status === 401) await clearExpired();
        throw error;
      }
      await save(next);
      return request(origin, next.accessToken);
    });
  }, [origin, enqueue, save, clearExpired]);

  return { member, busy, message, start, signOut, requestMember, clearMessage: () => setMessage("") };
}
