import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import { TodayPage } from "./app/Today";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const page = <T extends Record<string, any>>(load: () => Promise<T>, name: keyof T) =>
  lazy(() => load().then((m) => ({ default: m[name] as React.ComponentType })));

const SessionPage = page(() => import("./app/Session"), "SessionPage");
const GoalsPage = page(() => import("./app/Goals"), "GoalsPage");
const LearnPage = page(() => import("./app/Learn"), "LearnPage");
const ModulePage = page(() => import("./app/Learn"), "ModulePage");
const SkillPage = page(() => import("./app/Skill"), "SkillPage");
const ExercisePage = page(() => import("./app/Exercise"), "ExercisePage");
const CardsPage = page(() => import("./app/Cards"), "CardsPage");
const LabsPage = page(() => import("./app/Labs"), "LabsPage");
const LabPage = page(() => import("./app/Lab"), "LabPage");
const ProjectsPage = page(() => import("./app/Projects"), "ProjectsPage");
const ProjectPage = page(() => import("./app/Projects"), "ProjectPage");
const PortfolioPage = page(() => import("./app/Portfolio"), "PortfolioPage");
const VizStudioPage = page(() => import("./app/VizStudio"), "VizStudioPage");
const PlaygroundPage = page(() => import("./app/Playground"), "PlaygroundPage");
const RosettaPage = page(() => import("./app/Rosetta"), "RosettaPage");
const ProgressPage = page(() => import("./app/Progress"), "ProgressPage");
const ExamPage = page(() => import("./app/Exam"), "ExamPage");
const EcosystemPage = page(() => import("./app/Ecosystem"), "EcosystemPage");
const EcosystemEntryPage = page(() => import("./app/Ecosystem"), "EcosystemEntryPage");
const DatabasesPage = page(() => import("./app/Databases"), "DatabasesPage");
const UseCasesPage = page(() => import("./app/UseCases"), "UseCasesPage");
const SettingsPage = page(() => import("./app/Settings"), "SettingsPage");
const NotFound = page(() => import("./app/NotFound"), "NotFound");

const S = (el: React.ReactNode) => <Suspense fallback={<div className="muted p-6 text-sm">Loading...</div>}>{el}</Suspense>;

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <TodayPage /> },
      { path: "/session", element: S(<SessionPage />) },
      { path: "/goals", element: S(<GoalsPage />) },
      { path: "/learn", element: S(<LearnPage />) },
      { path: "/learn/:moduleId", element: S(<ModulePage />) },
      { path: "/skill/:skillId", element: S(<SkillPage />) },
      { path: "/exercise/:id", element: S(<ExercisePage />) },
      { path: "/cards", element: S(<CardsPage />) },
      { path: "/labs", element: S(<LabsPage />) },
      { path: "/labs/:id", element: S(<LabPage />) },
      { path: "/projects", element: S(<ProjectsPage />) },
      { path: "/projects/:id", element: S(<ProjectPage />) },
      { path: "/portfolio", element: S(<PortfolioPage />) },
      { path: "/viz", element: S(<VizStudioPage />) },
      { path: "/playground", element: S(<PlaygroundPage />) },
      { path: "/rosetta", element: S(<RosettaPage />) },
      { path: "/databases", element: S(<DatabasesPage />) },
      { path: "/progress", element: S(<ProgressPage />) },
      { path: "/exam", element: S(<ExamPage />) },
      { path: "/ecosystem", element: S(<EcosystemPage />) },
      { path: "/ecosystem/:id", element: S(<EcosystemEntryPage />) },
      { path: "/usecases", element: S(<UseCasesPage />) },
      { path: "/settings", element: S(<SettingsPage />) },
      { path: "*", element: S(<NotFound />) },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
