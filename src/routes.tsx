import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SignUpPage from './pages/SignUpPage';
import ProjectDetailPage from './pages/ProjectDetailPage';
import SettingsPage from './pages/SettingsPage';
import NotFound from './pages/NotFound';
import type { ReactNode } from 'react';

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  public?: boolean;
}

export const routes: RouteConfig[] = [
  { name: 'Home',     path: '/',                 element: <LandingPage />,      public: true },
  { name: 'Login',    path: '/login',            element: <LoginPage />,        public: true },
  { name: 'Sign Up',  path: '/sign-up',          element: <SignUpPage />,       public: true },
  { name: 'Pricing',  path: '/pricing',          element: <LandingPage />,      public: true },
  { name: 'Contact',  path: '/contact',          element: <LandingPage />,      public: true },
  { name: 'Settings', path: '/settings',         element: <SettingsPage /> },
  { name: 'Project',  path: '/project/:projectId', element: <ProjectDetailPage />, public: true },
  { name: 'Not Found', path: '/404',             element: <NotFound />,         public: true },
];
