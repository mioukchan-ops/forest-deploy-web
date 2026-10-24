import { win32 } from "node:path";

/** Operating-PC data paths remain fixed to its C drive and are resolved only at runtime. */
export function operatingPath(root: "ForestServer" | "ForestDeploy", ...parts: string[]): string {
  const drive = win32.parse(process.env.SystemRoot ?? "").root;
  if (drive.toUpperCase() !== "C:\\" || parts.some(part => !/^[A-Za-z0-9._-]+$/.test(part) || part === "." || part === ".."))
    throw new Error("OPERATING_PATH_UNAVAILABLE");
  return win32.join(drive, root, ...parts);
}
