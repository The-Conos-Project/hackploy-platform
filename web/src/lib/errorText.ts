/**
 * Server errors arrive as short English strings. This turns the ones users
 * can hit into the UI language; anything unknown becomes a generic line.
 */
const ERRORS: Record<string, { uz: string; en: string }> = {
  "already on a team": { uz: "Siz allaqachon jamoadasiz.", en: "You are already on a team." },
  "already submitted": { uz: "Bu flag allaqachon topshirilgan.", en: "This flag was already submitted." },
  "assignment not found": { uz: "Topshiriq topilmadi.", en: "Assignment not found." },
  "challenge not found": { uz: "Mashq topilmadi.", en: "Lab not found." },
  "challenge not in competition": { uz: "Bu mashq musobaqada yoʻq.", en: "This lab is not part of the competition." },
  "competition closed": { uz: "Musobaqa yopilgan.", en: "The competition is closed." },
  "competition not live": { uz: "Musobaqa hali boshlanmagan yoki tugagan.", en: "The competition is not running." },
  "current password incorrect": { uz: "Joriy parol notoʻgʻri.", en: "Current password is incorrect." },
  "deadline passed": { uz: "Muddat tugagan.", en: "The deadline has passed." },
  "enter the competition code first": { uz: "Avval musobaqa kodini kiriting.", en: "Enter the competition code first." },
  "flag required": { uz: "Flagni kiriting.", en: "Enter a flag." },
  "forbidden": { uz: "Bunga ruxsatingiz yoʻq.", en: "You don't have access to this." },
  "incorrect": { uz: "Flag notoʻgʻri.", en: "Incorrect flag." },
  "instance not found": { uz: "Lab topilmadi.", en: "Lab not found." },
  "invalid credentials": { uz: "Login yoki parol notoʻgʻri.", en: "Wrong username or password." },
  "invalid join code": { uz: "Guruh kodi notoʻgʻri.", en: "Invalid group code." },
  "invalid team code": { uz: "Jamoa kodi notoʻgʻri.", en: "Invalid team code." },
  "invalid url": { uz: "Havola notoʻgʻri.", en: "Invalid URL." },
  "join window closed": { uz: "Qoʻshilish muddati tugagan.", en: "Joining is closed." },
  "lab expired": { uz: "Lab vaqti tugagan.", en: "The lab has expired." },
  "lab image not ready, build first": { uz: "Lab hali tayyor emas. Avval build qiling.", en: "The lab image isn't built yet." },
  "lab is not running": { uz: "Lab ishlamayapti.", en: "The lab is not running." },
  "maximum concurrent labs reached": { uz: "Bir vaqtda ishlaydigan lablar chegarasiga yetdingiz. Birini toʻxtating.", en: "You've reached the limit of running labs. Stop one first." },
  "name required": { uz: "Nomini kiriting.", en: "Enter a name." },
  "no attempts remaining": { uz: "Urinishlar qolmadi.", en: "No attempts left." },
  "not found": { uz: "Topilmadi.", en: "Not found." },
  "not on a team": { uz: "Avval jamoaga qoʻshiling.", en: "Join a team first." },
  "not signed in": { uz: "Tizimga kiring.", en: "Please sign in." },
  "password must be 6-128 characters": { uz: "Parol 6 dan 128 belgigacha boʻlishi kerak.", en: "Password must be 6 to 128 characters." },
  "platform user limit reached": { uz: "Platformadagi foydalanuvchilar chegarasiga yetildi.", en: "The platform's user limit is reached." },
  "save a domain first": { uz: "Avval domenni saqlang.", en: "Save a domain first." },
  "team limit reached": { uz: "Jamoa toʻlgan.", en: "The team is full." },
  "this lab is not assigned to you": { uz: "Bu mashq sizga biriktirilmagan.", en: "This lab isn't assigned to you." },
  "too many attempts, try again later": { uz: "Urinishlar juda koʻp. Birozdan keyin qayta urining.", en: "Too many attempts. Try again later." },
  "username must be 3-32 chars: letters, numbers, underscore": { uz: "Login 3 dan 32 belgigacha: harf, raqam va _ boʻlishi mumkin.", en: "Username: 3 to 32 letters, digits or underscores." },
  "username reserved": { uz: "Bu login band qilingan.", en: "This username is reserved." },
  "username taken": { uz: "Bu login band.", en: "This username is taken." },
  "user not found": { uz: "Foydalanuvchi topilmadi.", en: "User not found." },
  "download failed": { uz: "Yuklab boʻlmadi. Havolani tekshiring.", en: "Download failed. Check the URL." },
};

const GENERIC = { uz: "Nimadir xato ketdi. Qayta urinib koʻring.", en: "Something went wrong. Try again." };

export function errorText(cause: unknown): string {
  const lang = document.documentElement.lang === "en" ? "en" : "uz";
  const raw = cause instanceof Error ? cause.message.trim() : "";
  const hit = ERRORS[raw.toLowerCase()];
  if (hit) return hit[lang];
  // Pack import errors explain the manifest problem; show those as they are.
  if (lang === "en" && raw && raw.length < 160) return raw;
  return GENERIC[lang];
}
