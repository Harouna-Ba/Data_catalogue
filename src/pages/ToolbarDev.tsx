import React from "react";
import ExcelLayout from "@/components/ExcelLayout";
import ExcelApp from "@/components/ExcelApp";

export default function ToolbarDev() {
  return (
    <ExcelLayout title="Excel Editor" subtitle="Éditeur de feuille de calcul complet">
      <ExcelApp />
    </ExcelLayout>
  );
}
