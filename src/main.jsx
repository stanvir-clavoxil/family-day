import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import Home from './pages/Home';
import Register from './pages/Register';
import { LangProvider } from './lib/i18n';
import Welcome from './components/Welcome';
import { Spinner } from './components/Ui';
const Frame = lazy(() => import('./pages/Frame'));
const Admin = lazy(() => import('./pages/admin/Admin'));
createRoot(document.getElementById('root')).render(
  <LangProvider><Welcome /><HashRouter><Suspense fallback={<Spinner />}><Routes>
    <Route path="/admin/*" element={<Admin />} />
    <Route path="/frame" element={<Frame />} />
    <Route path="/register" element={<Register />} />
    <Route path="*" element={<Home />} />
  </Routes></Suspense></HashRouter></LangProvider>);
