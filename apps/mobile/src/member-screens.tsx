import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Image, StyleSheet, Text, View } from "react-native";
import {
  createMemberGymPass, readMemberHome, readMemberVisits, MemberRequestError,
  type AuthorizedMemberRequest, type MemberHomeData, type MemberProfile, type MemberVisitPage,
} from "./member-api";
import { Action, palette } from "./mobile-ui";

const statusLabels = {
  ACTIVE: "Active", FROZEN: "Frozen", EXPIRED: "Expired", PENDING: "Pending", CANCELLED: "Cancelled",
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof MemberRequestError ? error.message : fallback;
}

export function formatDate(value: string, timezone: string, time = false) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: timezone, day: "numeric", month: "short", year: "numeric",
    ...(time ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(new Date(value));
}

function Loading() {
  return <ActivityIndicator accessibilityLabel="Loading" color={palette.amber} />;
}

export function MemberHome({ member, request, showPass, showBilling }: {
  member: MemberProfile; request: AuthorizedMemberRequest; showPass: () => void; showBilling: (view: "dues" | "receipts") => void;
}) {
  const [home, setHome] = useState<MemberHomeData | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let current = true;
    setMessage("");
    void request(readMemberHome).then(
      (data) => { if (current) setHome(data); },
      (error) => { if (current) setMessage(errorMessage(error, "Could not load Member Home. Try again.")); },
    );
    return () => { current = false; };
  }, [attempt, request]);

  const membership = home?.membership;
  const outstanding = home && new Intl.NumberFormat("en-IN", { style: "currency", currency: home.currency }).format(home.outstandingMinor / 100);
  return <>
    <Action label="Show gym pass" onPress={showPass} disabled={home?.gymPassAvailable === false} />
    {home?.gymPassAvailable === false && <Text style={styles.caption}>Ask the front desk if you need help with your membership.</Text>}
    {!home && !message && <Loading />}
    {!!message && <View style={styles.panel}>
      <Text accessibilityRole="alert" style={styles.issue}>{message}</Text>
      <Action label="Retry Member Home" onPress={() => setAttempt((value) => value + 1)} secondary />
    </View>}
    {home && <View style={styles.panel}>
      <View style={styles.membershipHeader}>
        <View style={styles.membershipName}>
          <Text style={styles.caption}>Membership</Text>
          <Text style={styles.title}>{membership?.planName ?? "No membership on file"}</Text>
        </View>
        {membership && <Text style={[styles.status, membership.status === "ACTIVE" && styles.activeStatus]}>{statusLabels[membership.status]}</Text>}
      </View>
      {membership && <Text style={styles.caption}>{membership.status === "EXPIRED" ? "Expired" : "Plan end date"} · {formatDate(membership.endsAt, home.timezone)}</Text>}
      <Text style={styles.caption}>Home branch · {member.branchName}</Text>
    </View>}
    {home && <View style={styles.panel}>
      <Text style={styles.caption}>Outstanding dues</Text>
      <Text style={styles.amount}>{outstanding}</Text>
      <Action label={home.outstandingMinor > 0 ? "Pay dues" : "View receipts"} onPress={() => showBilling(home.outstandingMinor > 0 ? "dues" : "receipts")} secondary />
    </View>}
  </>;
}

export function GymPass({ request }: { request: AuthorizedMemberRequest }) {
  const [foreground, setForeground] = useState(AppState.currentState !== "background" && AppState.currentState !== "inactive");
  const [attempt, setAttempt] = useState(0);
  const [pass, setPass] = useState<{ uri: string; deadline: number } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") setPass(null);
      setForeground(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!foreground) return;
    let current = true;
    setMessage("");
    void request(async (origin, token) => {
      const started = performance.now();
      const result = await createMemberGymPass(origin, token);
      return { uri: result.qrDataUrl, deadline: started + result.validForMs };
    }).then((next) => {
      if (!current) return;
      const left = Math.ceil((next.deadline - performance.now()) / 1000);
      if (left <= 0) {
        setMessage("The pass expired before it loaded. Refresh it or ask the front desk to check you in.");
        return;
      }
      setSeconds(left);
      setPass(next);
    }, (error) => {
      if (current) setMessage(errorMessage(error, "Could not load a gym pass. Check your connection or ask the front desk to check you in."));
    });
    return () => { current = false; };
  }, [attempt, foreground, request]);

  useEffect(() => {
    if (!pass || !foreground) return;
    const countdown = setInterval(() => {
      setSeconds(Math.max(0, Math.ceil((pass.deadline - performance.now()) / 1000)));
    }, 250);
    const renewal = setTimeout(() => {
      setPass(null);
      setAttempt((value) => value + 1);
    }, Math.max(0, pass.deadline - performance.now()));
    return () => { clearInterval(countdown); clearTimeout(renewal); };
  }, [foreground, pass]);

  return <View style={[styles.panel, styles.passPanel]}>
    <Text style={styles.title}>Scan at the front desk</Text>
    {pass && foreground && seconds > 0 ? <>
      <Image source={{ uri: pass.uri }} style={styles.qr} resizeMode="contain" accessible accessibilityLabel="Gym pass QR code" />
      <Text style={styles.caption}>Refreshes in {seconds}s</Text>
    </> : !message && <Loading />}
    {!!message && <>
      <Text accessibilityRole="alert" style={styles.issue}>{message}</Text>
      <Action label="Refresh pass" onPress={() => setAttempt((value) => value + 1)} />
    </>}
  </View>;
}

export function VisitHistory({ request }: { request: AuthorizedMemberRequest }) {
  const [history, setHistory] = useState<MemberVisitPage>({ items: [], nextCursor: null });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef(false);
  const running = useRef(false);

  const loadVisits = useCallback(async (cursor?: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      const page = await request((origin, token) => readMemberVisits(origin, token, cursor));
      if (!active.current) return;
      setHistory((previous) => ({ items: cursor ? [...previous.items, ...page.items] : page.items, nextCursor: page.nextCursor }));
      setLoaded(true);
    } catch (error) {
      if (active.current) setMessage(errorMessage(error, "Could not load your visits. Try again."));
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  }, [request]);

  useEffect(() => {
    active.current = true;
    void loadVisits();
    return () => { active.current = false; };
  }, [loadVisits]);

  return <>
    <Action label={busy ? "Loading visits…" : "Refresh visits"} secondary disabled={busy} onPress={() => void loadVisits()} />
    {!!message && <Text accessibilityRole="alert" style={styles.issue}>{message}</Text>}
    {busy && !loaded && <Loading />}
    {loaded && !history.items.length && <View style={styles.panel}><Text style={styles.caption}>Confirmed check-ins will appear here.</Text></View>}
    {history.items.length > 0 && <View style={styles.visitList}>{history.items.map((visit) => <View key={visit.id} style={styles.panel}>
      <Text style={styles.title}>{visit.branch.name}</Text>
      <Text style={styles.caption}>{formatDate(visit.checkedInAt, visit.branch.timezone, true)}</Text>
      <Text style={styles.caption}>{visit.source === "QR" ? "QR check-in" : "Front desk check-in"}</Text>
    </View>)}</View>}
    {history.nextCursor && <Action label="Load earlier visits" disabled={busy} onPress={() => void loadVisits(history.nextCursor ?? undefined)} />}
  </>;
}

const styles = StyleSheet.create({
  panel: { padding: 15, gap: 7, borderRadius: 13, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.panel },
  title: { color: palette.text, fontSize: 18, fontWeight: "800" },
  amount: { color: palette.text, fontSize: 25, fontWeight: "800" },
  caption: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  issue: { color: palette.issue, fontSize: 14, lineHeight: 20 },
  membershipHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  membershipName: { flexShrink: 1, gap: 3 },
  status: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, backgroundColor: "#3A2B1D", color: "#FFD296", fontWeight: "700" },
  activeStatus: { color: "#B8EDC6", backgroundColor: "#244534" },
  passPanel: { alignItems: "center", gap: 13 },
  qr: { width: "100%", maxWidth: 290, aspectRatio: 1, backgroundColor: "#fff" },
  visitList: { gap: 9 },
});
