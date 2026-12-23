export interface PolicyRules {
  minLength: boolean;
  maxLength: boolean;
  complexity: boolean;
  noName: boolean;
}

export type Strength = "" | "weak" | "fair" | "good" | "strong";

export function evaluatePolicy(password: string, loginName = ""): PolicyRules {
  const pw = password || "";
  return {
    minLength: pw.length >= 8,
    maxLength: pw.length <= 128,
    complexity: countCategories(pw) >= 3,
    noName: !hasLoginSubstring(pw, loginName),
  };
}

export function allPassed(rules: PolicyRules): boolean {
  return rules.minLength && rules.maxLength && rules.complexity && rules.noName;
}

export function policyError(password: string, loginName = ""): string | null {
  if (!password) return null;
  const rules = evaluatePolicy(password, loginName);
  if (!rules.minLength) return "Password must be at least 8 characters.";
  if (!rules.maxLength) return "Password must be at most 128 characters.";
  if (!rules.complexity) return "Password needs at least 3 of: uppercase, lowercase, number, special character.";
  if (!rules.noName) return "Password must not contain your login name.";
  return null;
}

export function calcStrength(password: string, loginName = ""): { level: Strength; label: string } {
  if (!password) return { level: "", label: "" };
  const rules = evaluatePolicy(password, loginName);
  let pts = 0;
  if (password.length >= 8) pts++;
  if (password.length >= 12) pts++;
  const cats = countCategories(password);
  if (cats >= 2) pts++;
  if (cats >= 3) pts++;
  if (rules.noName) pts++;
  const n = Math.min(4, Math.max(1, Math.ceil(pts / 1.25)));
  const levels: Strength[] = ["", "weak", "fair", "good", "strong"];
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  return { level: levels[n], label: labels[n] };
}

function countCategories(pw: string): number {
  let s = 0;
  if (/[A-Z]/.test(pw)) s++;
  if (/[a-z]/.test(pw)) s++;
  if (/[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

function hasLoginSubstring(pw: string, loginName: string): boolean {
  if (!loginName) return false;
  const pwLower = pw.toLowerCase();
  const nameLower = loginName.toLowerCase().split("@")[0];
  const chunks = nameLower.match(/[a-z0-9]{3,}/g) || [];
  return chunks.some((chunk) => pwLower.includes(chunk));
}
