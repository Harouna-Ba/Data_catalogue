import { useNavigate } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import DbtProjectManager from "@/components/dbt/DbtProjectManager";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Gitlab, FolderTree, ArrowLeft } from "lucide-react";
import { useState } from "react";

export default function DbtStudio() {
  const navigate = useNavigate();
  const { folders, activeProjectId } = useApp();
  const [selectedProject, setSelectedProject] = useState<string | null>(activeProjectId || null);

  // Déterminer les projets DBT (ceux qui ont un dossier "models")
  const dbtProjects = folders
    .filter(f => !f.parentId) // Root projects only
    .filter(f => folders.some(child => child.parentId === f.id && child.name === "models"))
    .sort((a, b) => a.name.localeCompare(b.name));

  const selectedProjectData = selectedProject 
    ? folders.find(f => f.id === selectedProject)
    : null;

  if (selectedProjectData && selectedProject) {
    return (
      <AppLayout
        title={selectedProjectData.name}
        subtitle="DBT Project Management — Lineage, Tests & Documentation"
        actions={
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setSelectedProject(null)}
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-2" />
            Back to Projects
          </Button>
        }
      >
        <div className="p-6 h-full overflow-y-auto">
          <DbtProjectManager 
            projectId={selectedProject}
            projectName={selectedProjectData.name}
          />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      title="DBT Studio"
      subtitle="Manage DBT projects — transform, test, and document your data"
      actions={
        dbtProjects.length > 0 ? (
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => navigate("/catalog")}
          >
            <FolderTree className="w-3.5 h-3.5 mr-2" />
            Go to Catalog
          </Button>
        ) : null
      }
    >
      <div className="p-6">
        {dbtProjects.length === 0 ? (
          <Card className="p-12 text-center">
            <Gitlab className="w-16 h-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">No DBT Projects Found</h3>
            <p className="text-sm text-muted-foreground mb-6">
              Create a new DBT project from the Catalog to get started with data transformation.
            </p>
            <Button onClick={() => navigate("/catalog")}>
              <FolderTree className="w-4 h-4 mr-2" />
              Go to Catalog
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {dbtProjects.map(project => {
                const models = folders.filter(f => f.parentId === project.id && f.name === "models");
                const hasModels = models.length > 0;
                const modelCount = folders.filter(
                  f => folders.some(m => m.id === models[0]?.id && f.parentId === m.id)
                ).length;

                return (
                  <Card
                    key={project.id}
                    className="p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => setSelectedProject(project.id)}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded bg-orange-500/10">
                          <Gitlab className="w-5 h-5 text-orange-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-sm">{project.name}</h3>
                          <p className="text-xs text-muted-foreground">DBT Project</p>
                        </div>
                      </div>
                      <Badge variant="secondary" className="text-xs">DBT</Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2 bg-blue-500/10 rounded">
                        <div className="text-blue-600 font-semibold">{modelCount}</div>
                        <div className="text-muted-foreground">Models</div>
                      </div>
                      <div className="p-2 bg-purple-500/10 rounded">
                        <div className="text-purple-600 font-semibold">Active</div>
                        <div className="text-muted-foreground">Status</div>
                      </div>
                    </div>

                    <Button
                      className="w-full mt-3"
                      size="sm"
                      variant="outline"
                    >
                      Open Project
                    </Button>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
