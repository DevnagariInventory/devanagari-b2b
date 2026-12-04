import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { Image } from "@react-pdf/renderer";

// The business logo printed on every PDF. Save it as assets/logo.png; until then each layout shows its own stand-in.
const FILE = path.join(process.cwd(), "assets", "logo.png");

export const hasLogo = () => existsSync(FILE);

export default function Logo({ size, fallback = null }: { size: number; fallback?: React.ReactNode }) {
  if (!hasLogo()) return <>{fallback}</>;
  return <Image src={{ data: readFileSync(FILE), format: "png" }} style={{ width: size, height: size, objectFit: "contain" }} />;
}
