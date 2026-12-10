/** Builds WhatsApp and email share links. Ten-digit Indian mobile numbers get the 91 country code. */
export function whatsappNumber(raw: string | null | undefined) {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 0) return null;
  return digits.length === 10 ? `91${digits}` : digits;
}

export function whatsappLink(raw: string | null | undefined, message: string) {
  const number = whatsappNumber(raw);
  const text = `text=${encodeURIComponent(message)}`;
  return number ? `https://wa.me/${number}?${text}` : `https://wa.me/?${text}`;
}

export function mailtoLink(email: string | null | undefined, subject: string, body: string) {
  const to = email ? encodeURIComponent(email) : "";
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
