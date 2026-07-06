import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import IntersectObserver from '@/components/common/IntersectObserver';
import { Toaster } from '@/components/ui/sonner';

import { routes } from './routes';

import { AuthProvider } from '@/contexts/AuthContext';
import { UserSyncProvider } from '@/contexts/UserSyncContext';

const App: React.FC = () => {
  return (
    <Router>
      <AuthProvider>
        <UserSyncProvider>
          <IntersectObserver />
          <Routes>
            {routes.map((route, index) => (
              <Route
                key={index}
                path={route.path}
                element={route.element}
              />
            ))}
            <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
          <Toaster position="top-center" />
        </UserSyncProvider>
      </AuthProvider>
    </Router>
  );
};

export default App;
