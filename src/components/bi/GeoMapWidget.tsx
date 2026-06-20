import { useMemo, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import type { WidgetConfig } from "@/pages/BiStudio";
import { applyGlobalFilters, type GlobalFilter } from "@/components/bi/GlobalFilterBar";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface Props {
  config: WidgetConfig;
  globalFilters?: GlobalFilter[];
  dashboardDataSources?: Array<{ id: string; headers?: string[]; rows?: any[][]; columns?: Array<{ name: string; type: string }>; data?: any[] }>;
}

const LAT_RX = /^(lat|latitude|y_coord|gps_lat)$/i;
const LNG_RX = /^(lng|lon|long|longitude|x_coord|gps_lon|gps_lng)$/i;

function detectGeoColumns(headers: string[], xColumn?: string, yColumns?: string[]) {
  // Allow override via xColumn=lat, yColumns[0]=lng
  const explicitLat = xColumn && headers.includes(xColumn) ? xColumn : null;
  const explicitLng = yColumns && yColumns[0] && headers.includes(yColumns[0]) ? yColumns[0] : null;
  const lat = explicitLat || headers.find(h => LAT_RX.test(h)) || null;
  const lng = explicitLng || headers.find(h => LNG_RX.test(h)) || null;
  return { lat, lng };
}

export default function GeoMapWidget({ config, globalFilters = [], dashboardDataSources = [] }: Props) {
  const { datasets } = useApp();
  const dataSources = dashboardDataSources.length > 0 ? dashboardDataSources : datasets;
  const ds = dataSources.find(d => d.id === config.datasetId);

  const { points, center, label, value } = useMemo(() => {
    if (!ds) return { points: [] as { lat: number; lng: number; label: string; value: number | null }[], center: [48.85, 2.35] as [number, number], label: "", value: "" };
    const { lat, lng } = detectGeoColumns(ds.headers, config.xColumn, config.yColumns);
    if (!lat || !lng) return { points: [], center: [48.85, 2.35] as [number, number], label: "", value: "" };
    const latIdx = ds.headers.indexOf(lat);
    const lngIdx = ds.headers.indexOf(lng);
    const labelCol = config.yColumns[1] || ds.headers.find(h => /name|city|region|country|label/i.test(h)) || ds.headers[0];
    const valueCol = config.yColumns[2] || ds.headers.find(h => /value|count|amount|total|sales|revenue/i.test(h)) || null;
    const labelIdx = labelCol ? ds.headers.indexOf(labelCol) : -1;
    const valueIdx = valueCol ? ds.headers.indexOf(valueCol) : -1;

    const rows = applyGlobalFilters(ds.rows, ds.headers, globalFilters);
    const pts: { lat: number; lng: number; label: string; value: number | null }[] = [];
    for (const r of rows) {
      const la = Number(r[latIdx]);
      const ln = Number(r[lngIdx]);
      if (!isFinite(la) || !isFinite(ln) || (la === 0 && ln === 0)) continue;
      pts.push({
        lat: la, lng: ln,
        label: labelIdx >= 0 ? String(r[labelIdx]) : `${la.toFixed(3)}, ${ln.toFixed(3)}`,
        value: valueIdx >= 0 ? Number(r[valueIdx]) : null,
      });
    }
    const c: [number, number] = pts.length
      ? [pts.reduce((a, p) => a + p.lat, 0) / pts.length, pts.reduce((a, p) => a + p.lng, 0) / pts.length]
      : [48.85, 2.35];
    return { points: pts, center: c, label: labelCol || "", value: valueCol || "" };
  }, [ds, config, globalFilters]);

  // Fix Leaflet default icon
  useEffect(() => {
    delete (L.Icon.Default.prototype as any)._getIconUrl;
  }, []);

  if (!ds) {
    return <div className="flex items-center justify-center h-full text-muted-foreground text-xs">Sélectionnez un dataset</div>;
  }

  const { lat, lng } = detectGeoColumns(ds.headers, config.xColumn, config.yColumns);
  if (!lat || !lng) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground text-xs gap-1 p-3 text-center">
        <span>Aucune colonne GPS détectée.</span>
        <span className="text-[10px]">Configurez l'axe X = latitude, Y[0] = longitude (ex: <code>lat</code>, <code>lng</code>).</span>
      </div>
    );
  }

  if (!points.length) {
    return <div className="flex items-center justify-center h-full text-muted-foreground text-xs">Aucun point géographique exploitable</div>;
  }

  // Compute radii based on value
  const vals = points.map(p => p.value ?? 0);
  const maxV = Math.max(...vals, 1);
  const minV = Math.min(...vals, 0);

  return (
    <div className="h-full w-full overflow-hidden rounded-md">
      <MapContainer center={center} zoom={points.length > 1 ? 4 : 10} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        <TileLayer
          attribution='&copy; OpenStreetMap'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.slice(0, 2000).map((p, i) => {
          const v = p.value ?? 0;
          const norm = maxV > minV ? (v - minV) / (maxV - minV) : 0.5;
          const r = 4 + norm * 16;
          return (
            <CircleMarker key={i} center={[p.lat, p.lng]} radius={r} pathOptions={{ color: "hsl(215,60%,42%)", fillColor: "hsl(215,60%,55%)", fillOpacity: 0.55, weight: 1 }}>
              <Popup>
                <div className="text-xs">
                  <div className="font-semibold">{p.label}</div>
                  <div>lat: {p.lat.toFixed(4)}</div>
                  <div>lng: {p.lng.toFixed(4)}</div>
                  {p.value != null && <div>{value}: {p.value}</div>}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
