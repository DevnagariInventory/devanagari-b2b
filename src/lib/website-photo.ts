// Downloads one book photo from the website's picture store. Server only.
import { IMAGE_TYPES, MAX_IMAGE_BYTES, looksLikeImage } from "./uploads";

// The addresses come from another system, so only the picture store the website uses is ever contacted.
const PHOTO_HOST = "ik.imagekit.io";

/** The photo and its real type, or null when it can't be used. */
export async function downloadWebsitePhoto(address: string): Promise<{ data: Buffer; ext: string } | null> {
  try {
    const url = new URL(address);
    if (url.protocol !== "https:" || url.host !== PHOTO_HOST) return null;
    url.search = "?tr=w-1600,c-at_max"; // large enough for the product page, far smaller than the original
    const res = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000) });
    if (!res.ok || Number(res.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) return null;
    const data = Buffer.from(await res.arrayBuffer());
    const ext = Object.values(IMAGE_TYPES).find((e) => looksLikeImage(data, e));
    return ext && data.length <= MAX_IMAGE_BYTES ? { data, ext } : null;
  } catch {
    return null;
  }
}
