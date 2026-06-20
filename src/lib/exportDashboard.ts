export async function renderElementAsCanvas(element: HTMLElement) {
  const html2canvasModule = await import("html2canvas");
  const html2canvas = (html2canvasModule as any).default || html2canvasModule;
  return html2canvas(element, {
    backgroundColor: "#ffffff",
    scale: Math.min(3, window.devicePixelRatio * 1.5),
    useCORS: true,
    scrollX: -window.scrollX,
    scrollY: -window.scrollY,
    windowWidth: element.scrollWidth,
    windowHeight: element.scrollHeight,
  });
}

export function downloadCanvasAsPng(canvas: HTMLCanvasElement, fileName: string) {
  return new Promise<void>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        return reject(new Error("Impossible de générer l'image PNG"));
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
      resolve();
    }, "image/png");
  });
}

export async function exportElementAsPng(element: HTMLElement, fileName: string) {
  const canvas = await renderElementAsCanvas(element);
  await downloadCanvasAsPng(canvas, fileName);
}
