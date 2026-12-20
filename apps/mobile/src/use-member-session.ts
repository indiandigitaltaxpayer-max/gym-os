import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { MemberRequestError, readMember, refreshMember, revokeMember, type MemberProfile, type MemberSession } from "./member-api";

const sessionKey = "gym-growth-os.member-session";
const storeOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export function useMemberSession(origin: string | null) {
  const active = useRef<MemberSession | null>(null);
  const running = useRef(false);
  const [member, setMember] = useState<MemberProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const perform = useCallback(async (operation: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      await operation();
    } catch (error) {
      setMessage(error instanceof MemberRequestError ? error.message : "Could not connect or save your session. Try again.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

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
      active.current = null;
      setMember(null);
      await SecureStore.deleteItemAsync(sessionKey, storeOptions);
      setMessage("Please sign in again.");
    }
  }), [origin, perform, save]);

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
      onSuccess();
    });
  }

  function signOut() {
    return perform(async () => {
      const session = active.current;
      await SecureStore.deleteItemAsync(sessionKey, storeOptions);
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

  return { member, busy, message, start, signOut, clearMessage: () => setMessage("") };
}
