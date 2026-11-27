import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { LoginScreen } from './components/LoginScreen';
import { Layout } from './components/Layout';
import { InicioView } from './modules/InicioView';
import { TurnosView } from './modules/TurnosView';
import { AdmisionView } from './modules/AdmisionView';
import { ReportesView } from './modules/ReportesView';
import { IntervencionesView } from './modules/IntervencionesView';
import { ClientesView } from './modules/ClientesView';
import { VehiculosView } from './modules/VehiculosView';
import { PresupuestosView } from './modules/PresupuestosView';
import { CajaView } from './modules/CajaView';
import { MetricasView } from './modules/MetricasView';
import { MapaView } from './modules/MapaView';
import { RecordatoriosView } from './modules/RecordatoriosView';
import { ProveedoresView } from './modules/ProveedoresView';
import { AyudaView } from './modules/AyudaView';
import { AjustesView } from './modules/AjustesView';

const AppRouter: React.FC = () => {
  const { role, activeModule } = useApp();

  if (!role) {
    return <LoginScreen />;
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'inicio':
        return <InicioView />;
      case 'turnos':
        return <TurnosView />;
      case 'admision':
        return <AdmisionView />;
      case 'reportes':
        return <ReportesView />;
      case 'intervenciones':
        return <IntervencionesView />;
      case 'clientes':
        return <ClientesView />;
      case 'vehiculos':
        return <VehiculosView />;
      case 'presupuestos':
        return <PresupuestosView />;
      case 'caja':
        return <CajaView />;
      case 'metricas':
        return <MetricasView />;
      case 'mapa':
        return <MapaView />;
      case 'recordatorios':
        return <RecordatoriosView />;
      case 'proveedores':
        return <ProveedoresView />;
      case 'ayuda':
        return <AyudaView />;
      case 'ajustes':
        return role === 'admin' ? <AjustesView /> : <InicioView />;
      default:
        return <InicioView />;
    }
  };

  return <Layout>{renderModule()}</Layout>;
};

export default function App() {
  return (
    <AppProvider>
      <AppRouter />
    </AppProvider>
  );
}
