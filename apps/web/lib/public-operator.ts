export function publicOperator() {
  if (process.env.PUBLIC_SUPPORT_READY !== "true") return null;
  const name = process.env.PUBLIC_OPERATOR_NAME?.trim();
  const email = process.env.PUBLIC_SUPPORT_EMAIL?.trim();
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\r\n]/.test(name + email)) return null;
  const website = process.env.PUBLIC_OPERATOR_WEBSITE?.trim();
  let safeWebsite: string | undefined;
  if (website) {
    try { const url = new URL(website); if (url.protocol === "https:" && !url.username && !url.password) safeWebsite = url.href; }
    catch { /* An optional website is omitted if it is not a valid public HTTPS URL. */ }
  }
  return { name, email, website: safeWebsite };
}
