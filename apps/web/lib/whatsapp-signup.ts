type MetaSdk = {
  init(options: { appId: string; version: string; autoLogAppEvents: boolean; xfbml: boolean }): void;
  login(callback: (response: { authResponse?: { code?: string } }) => void, options: Record<string, unknown>): void;
};
declare global { interface Window { FB?: MetaSdk; fbAsyncInit?: () => void } }
let sdkPromise: Promise<MetaSdk> | undefined;

export function loadWhatsAppSdk(appId: string, version: string): Promise<MetaSdk> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<MetaSdk>((resolve, reject) => {
    const initialize = () => {
      if (!window.FB) { reject(new Error("Meta login could not load. Try again.")); return; }
      window.FB.init({ appId, version, autoLogAppEvents: false, xfbml: false });
      resolve(window.FB);
    };
    if (window.FB) { initialize(); return; }
    const timeout = window.setTimeout(() => reject(new Error("Meta login took too long to load. Try again.")), 20000);
    window.fbAsyncInit = () => { window.clearTimeout(timeout); initialize(); };
    document.getElementById("gym-whatsapp-sdk")?.remove();
    const script = document.createElement("script");
    script.id = "gym-whatsapp-sdk"; script.src = "https://connect.facebook.net/en_US/sdk.js"; script.async = true; script.defer = true; script.crossOrigin = "anonymous";
    script.onerror = () => { window.clearTimeout(timeout); reject(new Error("Could not load Meta login. Check your connection or browser settings.")); };
    document.body.appendChild(script);
  }).catch(error => { sdkPromise = undefined; throw error; });
  return sdkPromise;
}

export function launchWhatsAppSignup(sdk: MetaSdk, configId: string): Promise<{ code: string; wabaId: string; phoneNumberId: string }> {
  return new Promise((resolve, reject) => {
    let code: string | undefined;
    let assets: { wabaId: string; phoneNumberId: string } | undefined;
    let codeTimeout: number | undefined;
    const finish = (error?: string) => {
      window.removeEventListener("message", message);
      window.clearTimeout(timeout); window.clearTimeout(codeTimeout);
      if (error) reject(new Error(error));
      else resolve({ code: code!, ...assets! });
    };
    const complete = () => { if (code && assets) finish(); };
    const message = (event: MessageEvent) => {
      let origin: URL;
      try { origin = new URL(event.origin); } catch { return; }
      if (origin.protocol !== "https:" || !(origin.hostname === "facebook.com" || origin.hostname.endsWith(".facebook.com"))) return;
      try {
        if (typeof event.data === "string" && event.data.length > 10000) return;
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (data.event === "CANCEL" || data.event === "ERROR") { finish("WhatsApp connection was not completed. You can try again."); return; }
        if (data.event !== "FINISH") { if (String(data.event).startsWith("FINISH")) finish("This number needs assisted setup. Contact platform support."); return; }
        const wabaId = data.data?.waba_id;
        const phoneNumberId = data.data?.phone_number_id;
        if (typeof wabaId !== "string" || typeof phoneNumberId !== "string" || !/^\d+$/.test(wabaId) || !/^\d+$/.test(phoneNumberId)) return;
        assets = { wabaId, phoneNumberId }; complete();
      } catch { /* Ignore unrelated window messages; never log codes or session data. */ }
    };
    const timeout = window.setTimeout(() => finish("WhatsApp signup timed out. Connect again."), 10 * 60000);
    window.addEventListener("message", message);
    try {
      sdk.login(response => {
        code = response.authResponse?.code;
        if (!code) { finish("Meta authorization was cancelled. Connect again when ready."); return; }
        codeTimeout = window.setTimeout(() => finish("Meta did not return the selected phone number. Connect again."), 8000);
        complete();
      }, { config_id: configId, response_type: "code", override_default_response_type: true, extras: { setup: {} } });
    } catch { finish("Could not open Meta login. Allow the popup and try again."); }
  });
}
