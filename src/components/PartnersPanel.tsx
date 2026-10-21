import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExternalLink, Handshake } from "lucide-react";
import ventLogo from "@/assets/partner-vent.png";
import { defaultSiteConfig, loadSiteConfig, mergeSiteConfig, type SiteConfig } from "@/lib/site-config";

// Fallback art for the one seeded partner (Vent.) when no logoUrl override is set, so the
// bundled asset keeps working even though partners are otherwise fully dynamic now.
const KNOWN_LOGOS: Record<string, string> = { "https://justvent.net/": ventLogo };

export function PartnersPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [config, setConfig] = useState(defaultSiteConfig);

  useEffect(() => {
    if (!open) return;
    void loadSiteConfig().then(setConfig);
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<SiteConfig>).detail;
      if (detail) setConfig(mergeSiteConfig(detail));
    };
    window.addEventListener("site-config-updated", onUpdate);
    return () => window.removeEventListener("site-config-updated", onUpdate);
  }, [open]);

  const partners = config.partners;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:w-full max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">🤝 Partners</DialogTitle>
        </DialogHeader>
        <p className="mb-4 text-sm text-muted-foreground">
          Places we like, run by people who care about the same things we do.
        </p>
        {partners.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">No partners listed yet.</p>}
        <div className="grid gap-5">
          {partners.map((p) => {
            const logo = p.logoUrl || KNOWN_LOGOS[p.url];
            return (
              <a
                key={p.url}
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block overflow-hidden rounded-3xl border border-border surface-card hover:surface-card-hover hover:border-primary/60"
              >
                <div className="grid h-32 w-full place-items-center bg-[#f5efe4] sm:h-36">
                  {logo ? (
                    <img
                      src={logo}
                      alt={`${p.name} — anonymous venting website logo`}
                      loading="lazy"
                      className="h-24 w-24 rounded-2xl object-contain sm:h-28 sm:w-28"
                    />
                  ) : (
                    <Handshake className="h-12 w-12 text-muted-foreground" />
                  )}
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-2 text-xl font-semibold text-foreground">
                    {p.name}
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="mt-1 break-all text-sm text-primary">{p.url}</div>
                  <p className="mt-2 text-base text-muted-foreground">{p.blurb}</p>
                </div>
              </a>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
