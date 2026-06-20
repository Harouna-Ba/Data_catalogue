import AppLayout from "@/components/AppLayout";
import DataManipView from "@/components/data-manip/DataManipView";

export default function DataManip() {
  return (
    <AppLayout title="Data Manip" subtitle="Manipulation avancée des CSV / Excel">
      <DataManipView />
    </AppLayout>
  );
}
