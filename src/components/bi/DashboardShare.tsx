import { useState } from "react";
import { exportElementAsPng } from "@/lib/exportDashboard";
import { Button } from "@/components/ui/button";
import { Share2, Download, Copy, Check, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";
import type { Dashboard } from "@/pages/BiStudio";

interface DashboardShareProps {
  dashboard: Dashboard;
  onExport?: (format: "pdf" | "png") => Promise<void>;
}

export default function DashboardShare({ dashboard, onExport }: DashboardShareProps) {
  const { toast } = useToast();
  const [showShare, setShowShare] = useState(false);
  const [shareLink, setShareLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const handleGenerateShare = () => {
    // Generate a share token
    const token = btoa(JSON.stringify({
      dashboardId: dashboard.id,
      dashboardName: dashboard.name,
      timestamp: Date.now(),
    })).slice(0, 16);

    const link = `${window.location.origin}?shared_dashboard=${token}`;
    setShareLink(link);

    // Store in localStorage for demo purposes
    const sharedDashboards = JSON.parse(
      localStorage.getItem("shared_dashboards") || "{}"
    );
    sharedDashboards[token] = {
      dashboard: dashboard,
      sharedAt: new Date().toISOString(),
    };
    localStorage.setItem("shared_dashboards", JSON.stringify(sharedDashboards));

    toast({
      title: "Lien de partage généré",
      description: "Le lien a été créé avec succès",
    });
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({
      title: "Copié",
      description: "Le lien a été copié dans le presse-papiers",
    });
  };

  const handleExport = async (format: "pdf" | "png") => {
    setExporting(true);
    setShowExportMenu(false);
    try {
      const target = document.querySelector(".dashboard-content") as HTMLElement | null;
      if (!target) {
        throw new Error("Impossible de trouver le dashboard à exporter.");
      }

      const safeName = dashboard.name.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "dashboard";
      if (format === "png") {
        await exportElementAsPng(target, `${safeName}-${Date.now()}.png`);
        toast({
          title: "Export PNG réussi",
          description: `${dashboard.name} a été exporté en PNG`,
        });
      } else if (format === "pdf") {
        const html2canvasModule = await import("html2canvas");
        const html2canvas = (html2canvasModule as any).default || html2canvasModule;
        const canvas = await html2canvas(target, {
          backgroundColor: "#ffffff",
          scale: Math.min(3, window.devicePixelRatio * 1.5),
          useCORS: true,
          scrollX: -window.scrollX,
          scrollY: -window.scrollY,
          windowWidth: target.scrollWidth,
          windowHeight: target.scrollHeight,
        });

        const jsPDFModule = await import("jspdf");
        const jsPDF = (jsPDFModule as any).jsPDF || (jsPDFModule as any).default || jsPDFModule;
        const pdf = new jsPDF({
          orientation: "landscape",
          unit: "mm",
          format: "a4",
        });

        const pageWidth = 297;
        const pageHeight = 210;
        const margin = 10;
        const imgWidth = pageWidth - margin * 2;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        const imgData = canvas.toDataURL("image/png");

        pdf.setFillColor(255, 255, 255);
        pdf.rect(0, 0, pageWidth, pageHeight, "F");
        pdf.setFontSize(16);
        pdf.text(dashboard.name, margin, 16);
        pdf.addImage(imgData, "PNG", margin, 22, imgWidth, Math.min(imgHeight, pageHeight - 30));
        pdf.save(`${safeName}-${Date.now()}.pdf`);

        toast({
          title: "Export PDF réussi",
          description: `${dashboard.name} a été exporté en PDF`,
        });
      }

      if (onExport) {
        await onExport(format);
      }
    } catch (error) {
      toast({
        title: "Erreur d'export",
        description: error instanceof Error ? error.message : "Erreur inconnue",
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* Export Dropdown */}
      <div className="relative">
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5"
          onClick={() => setShowExportMenu((open) => !open)}
          disabled={exporting}
        >
          {exporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          Exporter
        </Button>

        {showExportMenu && (
          <div className="absolute top-full right-0 mt-1 bg-card border border-border rounded-md shadow-lg overflow-hidden z-50">
            <button
              onClick={() => handleExport("png")}
              className="block w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors"
              disabled={exporting}
            >
              Télécharger PNG
            </button>
            <button
              onClick={() => handleExport("pdf")}
              className="block w-full text-left px-3 py-2 text-sm hover:bg-muted transition-colors"
              disabled={exporting}
            >
              Télécharger PDF
            </button>
          </div>
        )}
      </div>

      {/* Share Button */}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          if (!shareLink) {
            handleGenerateShare();
          }
          setShowShare(!showShare);
        }}
        className="gap-1.5"
      >
        <Share2 className="w-3.5 h-3.5" />
        Partager
      </Button>

      {/* Share Modal */}
      <AnimatePresence>
        {showShare && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute top-full right-0 mt-2 p-4 bg-card border border-border rounded-lg shadow-lg min-w-80 z-50"
          >
            <h3 className="font-semibold text-sm mb-3">Partager ce dashboard</h3>
            
            {!shareLink ? (
              <Button
                onClick={handleGenerateShare}
                className="w-full"
                size="sm"
              >
                Générer un lien de partage
              </Button>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={shareLink}
                  readOnly
                  className="w-full px-3 py-2 rounded-md border border-border bg-muted text-xs font-mono text-muted-foreground"
                />
                <Button
                  onClick={handleCopyLink}
                  size="sm"
                  className="w-full gap-2"
                  variant="outline"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copié !
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copier le lien
                    </>
                  )}
                </Button>
              </div>
            )}

            <p className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">
              💡 Partagez ce lien avec d'autres utilisateurs pour qu'ils visualisent votre dashboard.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
