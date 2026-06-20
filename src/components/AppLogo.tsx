import { cn } from "@/lib/utils";

interface AppLogoProps {
  className?: string;
}

export default function AppLogo({ className }: AppLogoProps) {
  return (
    <img
      src="/logo.png"
      className={cn("w-full h-full object-contain", className)}
      alt="Sync Data Catalog logo"
      role="img"
    />
  );
}
