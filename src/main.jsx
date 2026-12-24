import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import Register from './pages/Register';
import { LangProvider } from './lib/i18n';
import { Spinner } from './components/Ui';
const Admin = lazy(() => import('./pages/admin/Admin'));
createRoot(document.getElementById('root')).render(
  <LangProvider><HashRouter><Suspense fallback={<Spinner />}><Routes>
    <Route path="/admin/*" element={<Admin />} />
    <Route path="*" element={<Register />} />
  </Routes></Suspense></HashRouter></LangProvider>);
