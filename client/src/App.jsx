import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Toaster } from 'react-hot-toast';
import Navbar from './components/layout/Navbar';
import Spinner from './components/ui/Spinner';

// Route-based code splitting (React.lazy + Suspense)
const CatalogPage = lazy(() => import('./pages/CatalogPage'));
const CourseDetailPage = lazy(() => import('./pages/CourseDetailPage'));
const CourseEditorPage = lazy(() => import('./pages/CourseEditorPage'));
const CabinetPage = lazy(() => import('./pages/CabinetPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const AuthForm = lazy(() => import('./components/auth/AuthForm'));

function AuthRoute() {
  const navigate = useNavigate();
  return (
    <div className="flex justify-center items-center py-12 px-4">
      <AuthForm onSuccess={() => navigate('/')} />
    </div>
  );
}

function MainContent() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Suspense
          fallback={
            <div className="py-16">
              <Spinner text="Загрузка страницы..." />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<CatalogPage />} />
            <Route path="/courses" element={<CatalogPage />} />
            <Route path="/courses/new" element={<CourseEditorPage />} />
            <Route path="/courses/:id" element={<CourseDetailPage />} />
            <Route path="/courses/:id/edit" element={<CourseEditorPage />} />
            <Route path="/cabinet" element={<CabinetPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/auth" element={<AuthRoute />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid #334155',
            },
          }}
        />
        <MainContent />
      </AuthProvider>
    </BrowserRouter>
  );
}
