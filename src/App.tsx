import React from 'react';
import { WorkspaceProvider, useWorkspace } from './core/store';
import { Layout } from './ui/Layout';
import { TopBar } from './ui/TopBar';
import { LeftPanel } from './ui/LeftPanel';
import { EditorStage } from './ui/EditorStage';
import { RightPanel } from './ui/RightPanel';
import { ProjectsView } from './ui/ProjectsView';
import { ThemesView } from './ui/ThemesView';
import { useNoFileNavigation } from './ui/FileDrop';

const Shell: React.FC = () => {
  const { view } = useWorkspace();
  // A file dropped outside a drop target must never replace the app in the browser tab.
  useNoFileNavigation();

  return (
    <Layout>
      <TopBar />
      {view === 'editor' ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <LeftPanel />
          <EditorStage />
          <RightPanel />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {view === 'projects' ? <ProjectsView /> : <ThemesView />}
        </div>
      )}
    </Layout>
  );
};

function App() {
  return (
    <WorkspaceProvider>
      <Shell />
    </WorkspaceProvider>
  );
}

export default App;
