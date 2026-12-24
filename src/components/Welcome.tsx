import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { useSession } from "@/lib/session";
import { defaultSiteConfig, loadSiteConfig, SiteConfig, mergeSiteConfig } from "@/lib/site-config";
import { Instagram, Youtube, Facebook, MessageCircle, Link as LinkIcon } from "lucide-react";

const SOCIAL_ICONS: Record<string, typeof Instagram> = {
  instagram: Instagram,
  youtube: Youtube,
  facebook: Facebook,
  discord: MessageCircle,
};

export function Welcome() {
  const { setWelcomeSeen } = useSession();
  const [config, setConfig] = useState(defaultSiteConfig);

  useEffect(() => {
    void loadSiteConfig().then(setConfig);
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<SiteConfig>).detail;
      if (detail) setConfig(mergeSiteConfig(detail));
    };
    window.addEventListener("site-config-updated", onUpdate);
    return () => window.removeEventListener("site-config-updated", onUpdate);
  }, []);

  useEffect(() => {
    if (!config.accentColor) return;
    document.documentElement.style.setProperty("--primary", config.accentColor);
    return () => document.documentElement.style.removeProperty("--primary");
  }, [config.accentColor]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background app-glow p-6 overflow-y-auto">
      <div className="max-w-xl w-full text-center animate-rise">
        <div className="mx-auto mb-7 h-[104px] w-[104px] shrink-0 grid place-items-center overflow-visible"><img src="data:image/png;base64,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" alt={`${config.brandName} logo`} width={104} height={104} className="block h-full w-full object-contain drop-shadow-lg" style={{ objectFit: "contain" }} /></div>
        <h1 className="text-5xl md:text-6xl font-semibold tracking-tight text-foreground">
          Welcome to <span className="text-gradient">{config.brandName}</span>
        </h1>
        <p className="mt-5 text-lg md:text-xl text-muted-foreground">{config.tagline}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2 text-xs text-muted-foreground">
          {config.welcomeBadges.map(t => <span key={t} className="rounded-full border border-border bg-card px-3 py-1.5">{t}</span>)}
        </div>
        {config.socialLinksVisible && config.socialLinks.length > 0 && (
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {config.socialLinks.map((link) => {
              const Icon = SOCIAL_ICONS[link.label.toLowerCase()] ?? LinkIcon;
              return (
                <a
                  key={link.label}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5"/> {link.label}
                </a>
              );
            })}
          </div>
        )}
        {config.welcomeCards.length > 0 && (
          <div className="mt-7 grid gap-3 sm:grid-cols-2 text-left">
            {config.welcomeCards.map((card) => (
              <div
                key={`${card.title}-${card.text}`}
                className={
                  config.welcomeCardSize === "sm"
                    ? "rounded-xl border border-border bg-card p-3"
                    : config.welcomeCardSize === "lg"
                      ? "rounded-2xl border border-border bg-card p-6"
                      : "rounded-2xl border border-border bg-card p-4"
                }
              >
                <div className={config.welcomeCardSize === "sm" ? "text-sm font-semibold text-foreground" : "font-semibold text-foreground"}>{card.title}</div>
                <p className={config.welcomeCardSize === "sm" ? "mt-1 text-xs text-muted-foreground" : "mt-1 text-sm text-muted-foreground"}>{card.text}</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-9">
          <Button size="lg" className="px-10 shadow-lg" onClick={() => setWelcomeSeen(true)}>{config.welcomeButton}</Button>
        </div>
        <Link to="/about" className="mt-5 inline-block text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
          Why we built this
        </Link>
        <span className="mx-2 text-xs text-muted-foreground">·</span>
        <Link to="/safety" className="inline-block text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
          How we keep this safe
        </Link>
      </div>
    </div>
  );
}
