export { cn } from "cn";

/**
 * Mengubah nomor HP/telepon Indonesia menjadi URL WhatsApp (https://wa.me/62...).
 * Mengembalikan null bila panjang digit tidak valid (< 9 digit).
 */
export function formatWhatsAppUrl(
  phone: string | null | undefined,
  defaultText?: string
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 9) return null;

  let normalized = digits;
  if (digits.startsWith("0")) {
    normalized = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    normalized = `62${digits}`;
  }

  const base = `https://wa.me/${normalized}`;
  if (defaultText && defaultText.trim()) {
    return `${base}?text=${encodeURIComponent(defaultText.trim())}`;
  }
  return base;
}
