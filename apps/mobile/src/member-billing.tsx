import { Directory, File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import {
  MemberRequestError, readMemberDues, readMemberReceipt, readMemberReceipts, startMemberCheckout, workspaceOrigin,
  type AuthorizedMemberRequest, type CheckoutMethod, type MemberReceiptDetail,
} from "./member-api";
import { formatDate } from "./member-screens";
import { Action, palette } from "./mobile-ui";

export type BillingView = "dues" | "receipts";

function message(error: unknown, fallback: string) {
  return error instanceof MemberRequestError ? error.message : fallback;
}

function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(minor / 100);
}

const paymentLabels: Record<CheckoutMethod, string> = {
  RAZORPAY: "Pay online",
  DIRECT_UPI: "Pay by bank UPI",
};
const receiptMethods: Record<string, string> = {
  CASH: "Cash", UPI: "UPI", CARD: "Card", BANK_TRANSFER: "Bank transfer", ONLINE: "Online", OTHER: "Other",
};

function useBillingPage<T extends { items: { id: string }[]; nextCursor: string | null }>(
  request: AuthorizedMemberRequest,
  read: (origin: string, token: string, before?: string) => Promise<T>,
) {
  const [page, setPage] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const active = useRef<symbol | null>(null);
  const load = useCallback(async (before?: string) => {
    if (active.current && before) return;
    const id = Symbol();
    active.current = id;
    setBusy(true);
    setProblem("");
    try {
      const next = await request((origin, token) => read(origin, token, before));
      if (active.current !== id) return;
      setPage((previous) => {
        if (!before || !previous) return next;
        const previousIds = new Set(previous.items.map((item) => item.id));
        return { ...next, items: [...previous.items, ...next.items.filter((item) => !previousIds.has(item.id))] };
      });
    } catch (error) {
      if (active.current === id) setProblem(message(error, "Could not update Billing. Try again."));
    } finally {
      if (active.current === id) {
        active.current = null;
        setBusy(false);
      }
    }
  }, [read, request]);
  useEffect(() => {
    void load();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active" && !active.current) void load();
    });
    return () => { active.current = null; appState.remove(); };
  }, [load]);
  return { page, busy, problem, load };
}

export function MemberBilling({ request, initialView, moveToTop }: {
  request: AuthorizedMemberRequest; initialView: BillingView; moveToTop: () => void;
}) {
  const [view, setView] = useState<BillingView>(initialView);
  function show(next: BillingView) {
    setView(next);
    moveToTop();
  }
  return <>
    <View style={styles.tabs}>
      {(["dues", "receipts"] as const).map((item) => <Pressable key={item} accessibilityRole="tab"
        accessibilityState={{ selected: view === item }}
        onPress={() => show(item)}
        style={[styles.tab, view === item && styles.selectedTab]}>
        <Text style={[styles.tabText, view === item && styles.selectedText]}>{item === "dues" ? "Pay dues" : "Receipts"}</Text>
      </Pressable>)}
    </View>
    {view === "dues" ? <Dues request={request} showReceipts={() => show("receipts")} /> : <Receipts request={request} moveToTop={moveToTop} />}
  </>;
}

function Dues({ request, showReceipts }: { request: AuthorizedMemberRequest; showReceipts: () => void }) {
  const { page, busy, problem, load } = useBillingPage(request, readMemberDues);
  const [opening, setOpening] = useState<{ id: string; method: CheckoutMethod } | null>(null);
  const [checkoutProblem, setCheckoutProblem] = useState("");
  const [lastMethod, setLastMethod] = useState<CheckoutMethod | null>(null);
  const inCheckout = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function pay(id: string, method: CheckoutMethod) {
    if (inCheckout.current) return;
    inCheckout.current = true;
    setOpening({ id, method });
    setCheckoutProblem("");
    try {
      const checkout = await request((origin, token) => startMemberCheckout(origin, token, id, method));
      if (!mounted.current) return;
      const url = new URL(checkout.url);
      const route = method === "DIRECT_UPI" ? /^\/upi\/[\w-]{43}$/ : /^\/pay\/[\w-]{43}$/;
      if (url.origin !== workspaceOrigin() || url.username || url.password || !route.test(url.pathname) || url.search || url.hash) {
        throw new Error("Invalid checkout destination");
      }
      await WebBrowser.openBrowserAsync(url.href, {
        toolbarColor: palette.background, controlsColor: palette.amber, dismissButtonStyle: "done",
      });
      if (mounted.current) {
        setLastMethod(method);
        void load();
      }
    } catch (error) {
      if (mounted.current) setCheckoutProblem(message(error, "Could not open checkout. Refresh your dues and try again."));
    } finally {
      inCheckout.current = false;
      if (mounted.current) setOpening(null);
    }
  }

  return <>
    {!!lastMethod && <Text accessibilityLiveRegion="polite" style={styles.note}>{lastMethod === "DIRECT_UPI"
      ? "Already paid by UPI? Send the transaction reference to your gym and wait for staff to verify the bank credit."
      : "If you paid, check Receipts or refresh dues once your payment is confirmed."}</Text>}
    {!!checkoutProblem && <Text accessibilityRole="alert" style={styles.issue}>{checkoutProblem}</Text>}
    {!!problem && <Text accessibilityRole="alert" style={styles.issue}>{problem}</Text>}
    {page?.items.length === 0 && !problem && <View style={styles.panel}><Text style={styles.title}>You’re all caught up</Text>
      <Text style={styles.note}>There are no outstanding invoices.</Text>
      <Action label="View receipts" secondary onPress={showReceipts} /></View>}
    {!!page?.items.length && page.methods.length === 0 && <Text style={styles.note}>Contact the gym to pay these dues.</Text>}
    {page?.items.map((invoice) => <View key={invoice.id} style={styles.panel}>
      <Text style={styles.title}>Invoice {invoice.invoiceNumber}</Text>
      <Text style={styles.note}>Due {formatDate(invoice.dueAt, page.timezone)}</Text>
      <Text style={styles.amount}>{money(invoice.totalMinor - invoice.paidMinor, page.currency)}</Text>
      {invoice.paidMinor > 0 && <Text style={styles.note}>{money(invoice.paidMinor, page.currency)} already paid</Text>}
      {page.methods.map((method) => <Action key={method} disabled={busy || !!opening} secondary={method === "DIRECT_UPI"}
        label={opening?.id === invoice.id && opening.method === method ? "Opening checkout…" : paymentLabels[method]}
        onPress={() => void pay(invoice.id, method)} />)}
    </View>)}
    {busy && <ActivityIndicator color={palette.amber} accessibilityLabel="Checking invoices" />}
    {page?.nextCursor && <Action secondary disabled={busy || !!opening} label="More invoices" onPress={() => void load(page.nextCursor!)} />}
    <Action secondary disabled={busy || !!opening} label="Refresh payment status" onPress={() => void load()} />
  </>;
}

function receiptRows(receipt: MemberReceiptDetail) {
  return [
    ["Receipt", receipt.receiptNumber],
    ["Member", `${receipt.memberName} · ${receipt.memberNumber}`],
    ["Invoice", receipt.invoice.invoiceNumber],
    ["Branch", receipt.invoice.branch.name],
    ["Paid on", formatDate(receipt.paidAt, receipt.timezone, true)],
    ["Payment method", receiptMethods[receipt.method] ?? receipt.method],
  ];
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function receiptHtml(receipt: MemberReceiptDetail) {
  const rows = receiptRows(receipt).map(([label, value]) => `<tr><th scope="row">${label}</th><td>${escapeHtml(value)}</td></tr>`).join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Payment receipt</title>
    <style>@page{margin:36pt}body{font:15px system-ui,sans-serif;color:#141516;margin:28px}h1{font-size:28px;margin:6px 0}
    .amount{font-weight:bold;font-size:22px;margin:24px 0}table{border-collapse:collapse;width:100%}
    th,td{text-align:left;padding:12px 0;border-bottom:1px solid #ddd}th{width:32%;font-weight:600}</style>
    </head><body><header><div>${escapeHtml(receipt.gymName)}</div><h1>Payment receipt</h1></header>
    <p class="amount">${escapeHtml(money(receipt.amountMinor, receipt.currency))} paid</p><table>${rows}</table></body></html>`;
}

const pdfMimeType = "application/pdf";
type ReceiptAction = "detail" | "preview" | "share" | "print";

async function createReceiptFile(receipt: MemberReceiptDetail, html: string) {
  const { base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64?.startsWith("JVBERi0")) throw new Error("Receipt PDF is invalid");

  // Write into this app's cache instead of relying on the print module's temporary URI.
  const folder = new Directory(Paths.cache, "member-receipts", receipt.id);
  folder.create({ idempotent: true, intermediates: true });
  const number = receipt.receiptNumber.replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 100);
  const output = new File(folder, `Receipt-${number || "payment"}.pdf`);
  output.create({ overwrite: true });
  await output.write(base64, { encoding: "base64" });
  if (!output.size) throw new Error("Receipt PDF is empty");
  return output;
}

function Receipts({ request, moveToTop }: { request: AuthorizedMemberRequest; moveToTop: () => void }) {
  const { page, busy, problem, load } = useBillingPage(request, readMemberReceipts);
  const [receipt, setReceipt] = useState<MemberReceiptDetail | null>(null);
  const [action, setAction] = useState<ReceiptAction | null>(null);
  const [issue, setIssue] = useState("");
  const [showPrint, setShowPrint] = useState(false);
  const pending = useRef<symbol | null>(null);
  useEffect(() => () => { pending.current = null; }, []);

  async function openReceipt(id: string, next: ReceiptAction) {
    if (pending.current) return;
    const operation = Symbol();
    pending.current = operation;
    setIssue("");
    setAction(next);
    if (next === "detail") setShowPrint(false);
    try {
      const detail = await request((origin, token) => readMemberReceipt(origin, token, id));
      if (pending.current !== operation) return;
      setReceipt(detail);
      if (next === "detail") {
        moveToTop();
        return;
      }
      const html = receiptHtml(detail);
      if (next === "print") {
        await Print.printAsync({ html });
        return;
      }
      const file = await createReceiptFile(detail, html);
      if (pending.current !== operation) return;
      if (next === "preview") {
        try {
          await file.preview({ mimeType: pdfMimeType, title: "Payment receipt" });
          return;
        } catch {
          // Android phones without a PDF viewer can still save the file through the share sheet.
        }
      }
      if (!await Sharing.isAvailableAsync()) throw new Error("Sharing unavailable");
      if (pending.current === operation) {
        await Sharing.shareAsync(file.uri, { mimeType: pdfMimeType, UTI: "com.adobe.pdf", dialogTitle: "Save or share receipt" });
      }
    } catch (error) {
      if (pending.current !== operation) return;
      if (error instanceof MemberRequestError && error.status === 404) {
        setReceipt(null);
        void load();
      }
      if (next === "preview" || next === "share") {
        setShowPrint(true);
        setIssue(message(error, "Could not open or share the PDF. Try Print receipt to use your phone’s print or save options."));
      } else {
        setIssue(message(error, next === "print" ? "The print window closed or could not open. You can try again." : "Could not open the receipt. Try again."));
      }
    } finally {
      if (pending.current === operation) {
        pending.current = null;
        setAction(null);
      }
    }
  }

  return <>
    {!!issue && <Text accessibilityRole="alert" style={styles.issue}>{issue}</Text>}
    {receipt ? <>
      <Action secondary label="Back to receipts" disabled={!!action} onPress={() => { setReceipt(null); setIssue(""); setShowPrint(false); moveToTop(); }} />
      <View style={styles.panel}>
        <Text style={styles.title}>{receipt.gymName}</Text>
        <Text style={styles.amount}>{money(receipt.amountMinor, receipt.currency)} paid</Text>
        {receiptRows(receipt).map(([label, value]) => <View key={label} style={styles.row}>
          <Text style={styles.note}>{label}</Text><Text style={styles.value}>{value}</Text>
        </View>)}
        <Action label={action === "preview" ? "Opening PDF…" : "Open PDF"} disabled={!!action} onPress={() => void openReceipt(receipt.id, "preview")} />
        <Action secondary label={action === "share" ? "Preparing PDF…" : "Save or share PDF"} disabled={!!action} onPress={() => void openReceipt(receipt.id, "share")} />
        {showPrint && <Action secondary label={action === "print" ? "Opening print…" : "Print receipt"} disabled={!!action} onPress={() => void openReceipt(receipt.id, "print")} />}
      </View>
    </> : <>
      {!!problem && <Text accessibilityRole="alert" style={styles.issue}>{problem}</Text>}
      <Action secondary disabled={busy || !!action} label="Refresh receipts" onPress={() => void load()} />
      {page?.items.length === 0 && !problem && <View style={styles.panel}><Text style={styles.title}>No receipts yet</Text>
        <Text style={styles.note}>Receipts appear here after the gym confirms payment.</Text></View>}
      {page?.items.map((item) => <Pressable key={item.id} accessibilityRole="button" disabled={!!action}
        accessibilityState={{ disabled: !!action }} accessibilityHint="Opens payment receipt"
        style={({ pressed }) => [styles.panel, pressed && styles.pressed]}
        onPress={() => void openReceipt(item.id, "detail")}>
        <Text style={styles.title}>{money(item.amountMinor, page.currency)} paid</Text>
        <Text style={styles.note}>{item.receiptNumber} · {formatDate(item.paidAt, page.timezone)}</Text>
        <Text style={styles.link}>View receipt</Text>
      </Pressable>)}
      {(busy || action === "detail") && <ActivityIndicator color={palette.amber} accessibilityLabel="Loading receipts" />}
      {page?.nextCursor && <Action secondary disabled={busy || !!action} label="More receipts" onPress={() => void load(page.nextCursor!)} />}
    </>}
  </>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 6, backgroundColor: palette.panel, borderRadius: 12, padding: 4 },
  tab: { flex: 1, justifyContent: "center", alignItems: "center", minHeight: 44, borderRadius: 8, padding: 6 },
  selectedTab: { backgroundColor: palette.amber },
  tabText: { color: palette.text, fontSize: 14, fontWeight: "700", textAlign: "center" },
  selectedText: { color: palette.amberInk },
  panel: { borderColor: palette.border, borderWidth: 1, backgroundColor: palette.panel, borderRadius: 14, padding: 16, gap: 10 },
  title: { color: palette.text, fontSize: 17, fontWeight: "800" },
  amount: { color: palette.amber, fontSize: 25, fontWeight: "800", fontVariant: ["tabular-nums"] },
  note: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  issue: { color: palette.issue, fontSize: 14, lineHeight: 20 },
  row: { borderTopColor: palette.border, borderTopWidth: 1, paddingTop: 8, gap: 2 },
  value: { color: palette.text, fontSize: 15, fontWeight: "600" },
  link: { color: palette.amber, fontSize: 14, fontWeight: "700" },
  pressed: { opacity: 0.8 },
});
