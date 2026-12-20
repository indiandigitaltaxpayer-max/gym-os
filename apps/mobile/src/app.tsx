import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import {
  ActivityIndicator, ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StatusBar, StyleSheet, Text, TextInput, View, type TextInputProps,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { activateMember, signInMember, workspaceOrigin } from "./member-api";
import { useMemberSession } from "./use-member-session";

const origin = workspaceOrigin();
const gymPhoto = require("../../web/public/images/gym-floor.jpg");
const palette = {
  background: "#141516", panel: "#212225", amber: "#F7C565", amberInk: "#231902",
  text: "#F6F3EB", muted: "#BEBAB1", border: "#3B3C40", issue: "#FFC6AA",
};

function Action({ label, onPress, disabled = false, secondary = false }: {
  label: string; onPress: () => void; disabled?: boolean; secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, secondary && styles.secondaryAction, pressed && styles.pressed, disabled && styles.disabled]}>
    <Text style={[styles.actionLabel, secondary && styles.secondaryLabel]}>{label}</Text>
  </Pressable>;
}

function Field({ label, ...input }: TextInputProps & { label: string }) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput {...input} accessibilityLabel={label} style={styles.input} placeholderTextColor={palette.muted} />
  </View>;
}

function MobileWorkspace() {
  const session = useMemberSession(origin);
  const [area, setArea] = useState<"member" | "work">("member");
  const [mode, setMode] = useState<"login" | "activate">("login");
  const [workspace, setWorkspace] = useState("");
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [workError, setWorkError] = useState("");
  const [opening, setOpening] = useState(false);

  function changeMode() {
    setMode((current) => current === "login" ? "activate" : "login");
    setPassword("");
    setCode("");
    session.clearMessage();
  }

  async function submit() {
    if (!origin) return;
    const server = origin;
    await session.start(
      () => mode === "activate" ? activateMember(server, code.trim().toLowerCase(), password) : signInMember(server, workspace.trim(), number.trim(), password),
      () => { setPassword(""); setCode(""); setMode("login"); },
    );
  }

  async function openWork() {
    if (!origin || opening) return;
    setOpening(true);
    setWorkError("");
    try {
      await WebBrowser.openBrowserAsync(`${origin}/?view=work`, {
        toolbarColor: palette.background,
        controlsColor: palette.amber,
        dismissButtonStyle: "done",
      });
    } catch {
      setWorkError("Could not open your gym workspace. Try again.");
    } finally {
      setOpening(false);
    }
  }

  const member = session.member;
  const activation = mode === "activate";
  const valid = activation ? /^[0-9a-f]{64}$/i.test(code.trim()) && password.length >= 12 : !!(workspace.trim() && number.trim() && password);
  const accent = member && /^#[0-9a-f]{6}$/i.test(member.gym.color) ? member.gym.color : palette.amber;

  return <SafeAreaView style={styles.safe}>
    <StatusBar barStyle="light-content" />
    <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <View style={styles.mark} importantForAccessibility="no">
            <View style={[styles.bar, { height: 10 }]} /><View style={[styles.bar, { height: 16 }]} /><View style={[styles.bar, { height: 22 }]} />
          </View>
          <Text style={styles.brandName}>Gym Growth OS</Text>
        </View>
        <View style={styles.tabs}>
          {(["member", "work"] as const).map((value) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: value === area }} onPress={() => setArea(value)}
            style={[styles.tab, value === area && styles.selectedTab]}>
            <Text style={[styles.tabLabel, value === area && styles.selectedTabLabel]}>{value === "member" ? "Member" : "Work"}</Text>
          </Pressable>)}
        </View>
        <ImageBackground source={gymPhoto} style={styles.hero} imageStyle={styles.heroPhoto}>
          <View style={styles.heroShade}>
            <Text style={styles.kicker}>{area === "work" ? "Staff and gym owners" : member?.gym.name ?? "Member access"}</Text>
            <Text accessibilityRole="header" style={styles.title}>{area === "work" ? "Your workspace" : member ? `Hi, ${member.firstName}` : activation ? "Activate account" : "Member sign-in"}</Text>
          </View>
        </ImageBackground>
        {!origin && <Text accessibilityRole="alert" style={styles.issue}>Gym Growth OS is unavailable. Set the workspace URL for this build.</Text>}
        {area === "work" ? <View style={styles.panel}>
          <Text style={styles.body}>Use your existing Gym Growth OS staff or owner account. Work shows the pages available to your role.</Text>
          <Action label={opening ? "Opening workspace…" : "Open workspace"} disabled={!origin || opening} onPress={() => void openWork()} />
          {!!workError && <Text accessibilityRole="alert" style={styles.issue}>{workError}</Text>}
        </View> : member ? <View style={styles.panel}>
          <View style={[styles.accountMarker, { backgroundColor: accent }]} importantForAccessibility="no" />
          <Text style={styles.accountName}>{member.firstName} {member.lastName}</Text>
          <Text style={styles.body}>{member.branchName} · {member.memberNumber}</Text>
          <Action label="Sign out" secondary disabled={session.busy} onPress={() => void session.signOut()} />
        </View> : <View style={styles.panel}>
          {activation ? <>
            <Text style={styles.body}>Ask your gym for a one-time code to activate or reset your password.</Text>
            <Field label="Activation code" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} maxLength={72} />
          </> : <>
            <Field label="Gym workspace" value={workspace} onChangeText={setWorkspace} autoCapitalize="none" autoCorrect={false} maxLength={100} />
            <Field label="Member number" value={number} onChangeText={setNumber} autoCapitalize="none" autoCorrect={false} autoComplete="username" maxLength={100} />
          </>}
          <Field label={activation ? "Create password" : "Password"} value={password} onChangeText={setPassword}
            secureTextEntry autoComplete={activation ? "new-password" : "current-password"} maxLength={128} onSubmitEditing={() => { if (valid && !session.busy) void submit(); }} />
          {activation && <Text style={styles.body}>Use at least 12 characters.</Text>}
          <Action label={activation ? "Activate account" : "Sign in"} disabled={!origin || session.busy || !valid} onPress={() => void submit()} />
          <Action label={activation ? "Back to sign-in" : "Activate or reset with a code"} secondary disabled={session.busy} onPress={changeMode} />
        </View>}
        {area === "member" && session.busy && <ActivityIndicator accessibilityLabel="Working" color={palette.amber} />}
        {area === "member" && !!session.message && <Text accessibilityRole="alert" style={styles.issue}>{session.message}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider><MobileWorkspace /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.background },
  content: { width: "100%", maxWidth: 500, alignSelf: "center", padding: 20, paddingBottom: 32, gap: 14 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  mark: { width: 38, height: 38, borderRadius: 10, backgroundColor: palette.amber, flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: 3, paddingBottom: 8 },
  bar: { width: 4, backgroundColor: palette.amberInk, borderRadius: 1, transform: [{ skewX: "-14deg" }] },
  brandName: { color: palette.text, fontSize: 17, fontWeight: "800" },
  tabs: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 12, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border },
  tab: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  selectedTab: { backgroundColor: palette.amber },
  tabLabel: { color: palette.muted, fontSize: 14, fontWeight: "700" },
  selectedTabLabel: { color: palette.amberInk },
  hero: { minHeight: 154, justifyContent: "flex-end", borderRadius: 14, overflow: "hidden", backgroundColor: palette.panel },
  heroPhoto: { opacity: 0.55 },
  heroShade: { backgroundColor: "rgba(14, 13, 12, 0.72)", paddingHorizontal: 17, paddingVertical: 13 },
  kicker: { color: palette.amber, fontWeight: "700", fontSize: 12 },
  title: { color: palette.text, fontSize: 33, lineHeight: 40, fontWeight: "900", letterSpacing: -0.9 },
  panel: { borderWidth: 1, borderColor: palette.border, backgroundColor: palette.panel, padding: 14, borderRadius: 14, gap: 11 },
  field: { gap: 5 },
  label: { color: palette.text, fontSize: 13, fontWeight: "700" },
  input: { borderWidth: 1, borderColor: palette.border, borderRadius: 9, backgroundColor: palette.background, color: palette.text, paddingHorizontal: 12, paddingVertical: 9, minHeight: 46, fontSize: 16 },
  body: { color: palette.muted, fontSize: 14, lineHeight: 21 },
  action: { backgroundColor: palette.amber, borderWidth: 1, borderColor: palette.amber, minHeight: 46, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, paddingVertical: 7 },
  secondaryAction: { backgroundColor: palette.panel, borderColor: palette.border },
  actionLabel: { color: palette.amberInk, fontSize: 14, fontWeight: "800", textAlign: "center" },
  secondaryLabel: { color: palette.text },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  accountName: { color: palette.text, fontSize: 20, fontWeight: "800" },
  accountMarker: { width: 24, height: 4, borderRadius: 2 },
  issue: { color: palette.issue, fontSize: 14, lineHeight: 20 },
});
