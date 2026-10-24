import { Server, type LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
import "@/styles/environment-switch.css";

export function EnvironmentSwitch({ value, onChange, disabled = false, noun = "", icon: Icon = Server }: {
  value: "dev" | "prod"; onChange: (value: "dev" | "prod") => void; disabled?: boolean; noun?: string; icon?: LucideIcon;
}) {
  return <div className="environment-switch" role="group" aria-label={`${noun || "배포"} 환경`}>
    {(["dev", "prod"] as const).map(target => <Button key={target} icon={Icon} variant={value === target ? "primary" : "secondary"} aria-pressed={value === target} disabled={disabled} onClick={() => onChange(target)}>{`${target === "dev" ? "개발" : "운영"}${noun ? ` ${noun}` : ""}`}</Button>)}
  </div>;
}
