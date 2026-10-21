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
        <img src="/sidethoughts-logo.png" alt={`${config.brandName} logo`} width={104} height={104} className="mx-auto mb-7 drop-shadow-lg" />
        <h1 className="text-5xl md:text-6xl font-semibold tracking-tight text-foreground">
          Welcome to <span className="text-gradient">{config.brandName}</span>
        </h1>
        <p className="mt-5 text-lg md:text-xl text-muted-foreground">{config.tagline}</p>
        {config.announcement && <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">{config.announcement}</div>}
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
