import React, { useState, useMemo } from 'react';
import {
  AbsenceRecord,
  AnnualOvertimeRecord,
  ImportHistoryItem,
  ReasonCatalogItem,
  WeeklyMatrixRecord,
} from '../../types';
import { formatSyncTimestampDisplay } from '../../services/cloudSync';

export interface FileImportViewProps {
  reasonsCatalog?: ReasonCatalogItem[];
  importHistory: ImportHistoryItem[];
  onImportCompleted?: () => void;
  onClearDatabase?: () => void;
  onDeleteBatch?: (batchId: string, fileName?: string) => void;
  onUpdateBatch?: (batchId: string, updated: Partial<ImportHistoryItem>) => void;
  onClearDemoData?: () => void;
  onRefreshData: () => void;
  onSyncCloud?: () => Promise<void>;
  isSyncing?: boolean;
  lastSyncTimestamp?: string | null;
  weeklyMatrixRecords?: WeeklyMatrixRecord[];
  annualOvertimeRecords?: AnnualOvertimeRecord[];
  absenceRecords?: AbsenceRecord[];
  totalRecords: { ot: number; att: number };
}

// Alias de exportación para compatibilidad con ImportHistoryView
export const ImportHistoryView: React.FC<FileImportViewProps> = (props) => (
  <FileImportView {...props} />
);

export const FileImportView: React.FC<FileImportViewProps> = ({
  importHistory,
  onRefreshData,
  onSyncCloud,
  isSyncing = false,
  lastSyncTimestamp,
  weeklyMatrixRecords = [],
  annualOvertimeRecords = [],
  absenceRecords = [],
  totalRecords,
}) => {
  const [internalSyncing, setInternalSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  // Sincronización manual bajo demanda conectada al flujo de Google Sheets
  const handleSyncNow = async () => {
    if (isSyncing || internalSyncing) return;
    setInternalSyncing(true);
    try {
      if (onSyncCloud) {
        await onSyncCloud();
      } else {
        await onRefreshData();
      }
      showToast('success', 'Fuentes de datos sincronizadas exitosamente desde la nube.');
    } catch (err: unknown) {
      console.error('Error al sincronizar fuentes en la nube:', err);
      const msg = err instanceof Error ? err.message : 'Error inesperado al sincronizar con Google Sheets';
      showToast('error', `Error al sincronizar: ${msg}`);
    } finally {
      setInternalSyncing(false);
    }
  };

  const syncingActive = isSyncing || internalSyncing;

  // Cálculos de resumen para la Matriz Semanal (Formato A 26v1)
  const matrizSummary = useMemo(() => {
    const count = weeklyMatrixRecords.length;
    const batch = importHistory.find(
      (b) => b.batchId === 'BATCH_CLOUD_MATRIZ_TE' || b.id === 'BATCH_CLOUD_MATRIZ_TE'
    );
    const weeksSet = new Set<string>();
    const dates: string[] = [];

    weeklyMatrixRecords.forEach((r) => {
      if (r.week) weeksSet.add(r.week);
      if (r.startDate) dates.push(r.startDate);
      if (r.endDate) dates.push(r.endDate);
    });

    dates.sort();
    const rangeDisplay =
      dates.length > 0
        ? `${dates[0]} al ${dates[dates.length - 1]}`
        : batch?.dateRangeCovered || (count > 0 ? 'Periodo activo en matriz' : 'Sin datos');

    const weeksDisplay =
      weeksSet.size > 0
        ? `${weeksSet.size} semana(s) detectada(s)`
        : 'Semanal';

    return {
      count,
      status: count > 0 ? 'Conectado / Activo' : 'En espera',
      dateRange: rangeDisplay,
      weeksDisplay,
      lastSync: batch?.importedAt || lastSyncTimestamp || null,
    };
  }, [weeklyMatrixRecords, importHistory, lastSyncTimestamp]);

  // Cálculos de resumen para el Catálogo Maestro de Personal y Líderes (Base TE)
  const baseTeSummary = useMemo(() => {
    const count = annualOvertimeRecords.length > 0 ? annualOvertimeRecords.length : totalRecords.ot;
    const batch = importHistory.find(
      (b) => b.batchId === 'BATCH_CLOUD_GOOGLE_SHEETS_TE' || b.id === 'BATCH_CLOUD_GOOGLE_SHEETS_TE'
    );

    const dates: string[] = [];
    annualOvertimeRecords.forEach((r) => {
      if (r.fecha) dates.push(r.fecha);
    });
    dates.sort();

    const rangeDisplay =
      dates.length > 0
        ? `${dates[0]} al ${dates[dates.length - 1]}`
        : batch?.dateRangeCovered || (count > 0 ? 'Acumulado anual consolidado' : 'Sin datos');

    return {
      count,
      status: count > 0 ? 'Conectado / Activo' : 'En espera',
      dateRange: rangeDisplay,
      lastSync: batch?.importedAt || lastSyncTimestamp || null,
    };
  }, [annualOvertimeRecords, totalRecords.ot, importHistory, lastSyncTimestamp]);

  // Cálculos de resumen para el Reporte de Ausentismo / Incidencias
  const absencesSummary = useMemo(() => {
    const count = absenceRecords.length > 0 ? absenceRecords.length : totalRecords.att;
    const batch = importHistory.find(
      (b) => b.batchId === 'BATCH_CLOUD_GOOGLE_SHEETS_ASIST' || b.id === 'BATCH_CLOUD_GOOGLE_SHEETS_ASIST'
    );

    const dates: string[] = [];
    absenceRecords.forEach((r) => {
      if (r.startDate) dates.push(r.startDate);
      if (r.endDate) dates.push(r.endDate);
    });
    dates.sort();

    const rangeDisplay =
      dates.length > 0
        ? `${dates[0]} al ${dates[dates.length - 1]}`
        : batch?.dateRangeCovered || (count > 0 ? 'Periodo de incidencias activo' : 'Sin datos');

    return {
      count,
      status: count > 0 ? 'Conectado / Activo' : 'En espera',
      dateRange: rangeDisplay,
      lastSync: batch?.importedAt || lastSyncTimestamp || null,
    };
  }, [absenceRecords, totalRecords.att, importHistory, lastSyncTimestamp]);

  // Definición de las 3 fuentes conectadas oficiales
  const connectedSources = [
    {
      id: 'matriz_te',
      name: 'Matriz Semanal de Tiempo Extra',
      format: 'Formato A 26v1',
      icon: 'bi-grid-3x3-gap-fill',
      iconBg: 'bg-indigo-50 text-indigo-600 border-indigo-200',
      badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      status: matrizSummary.status,
      count: matrizSummary.count,
      recordLabel: 'registros de matriz',
      extraDetail: matrizSummary.weeksDisplay,
      dateRange: matrizSummary.dateRange,
      lastSync: matrizSummary.lastSync,
      description: 'Matriz operacional semanal con desglose de prolongación y horas extraordinarias por turno.',
    },
    {
      id: 'base_te',
      name: 'Catálogo Maestro de Personal y Líderes',
      format: 'Base TE (Concentrado Anual)',
      icon: 'bi-people-fill',
      iconBg: 'bg-blue-50 text-blue-600 border-blue-200',
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
      status: baseTeSummary.status,
      count: baseTeSummary.count,
      recordLabel: 'registros históricos',
      extraDetail: 'Padrón activo + líderes',
      dateRange: baseTeSummary.dateRange,
      lastSync: baseTeSummary.lastSync,
      description: 'Concentrado histórico anual de tiempo extra, validaciones sindicales y catálogo de líderes.',
    },
    {
      id: 'absences',
      name: 'Reporte de Ausentismo / Incidencias',
      format: 'Concentrado de Ausencias',
      icon: 'bi-calendar2-week-fill',
      iconBg: 'bg-amber-50 text-amber-600 border-amber-200',
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200',
      status: absencesSummary.status,
      count: absencesSummary.count,
      recordLabel: 'incidencias registradas',
      extraDetail: 'Incapacidades y permisos',
      dateRange: absencesSummary.dateRange,
      lastSync: absencesSummary.lastSync,
      description: 'Bitácora oficial de ausentismo, justificaciones, licencias y costos por colaborador.',
    },
  ];

  // Orden cronológico descendente para la bitácora de sincronizaciones
  const sortedHistory = useMemo(() => {
    return [...importHistory].sort((a, b) => {
      const timeA = new Date(a.importedAt).getTime() || 0;
      const timeB = new Date(b.importedAt).getTime() || 0;
      return timeB - timeA;
    });
  }, [importHistory]);

  const getSourceDisplayName = (item: ImportHistoryItem): { title: string; badge: string; color: string } => {
    const raw = `${item.fileName || ''} ${item.batchId || ''}`.toLowerCase();
    if (raw.includes('matriz') || raw.includes('prolongacion') || raw.includes('formato a')) {
      return {
        title: 'Matriz Semanal de Tiempo Extra (Formato A 26v1)',
        badge: 'Matriz Semanal',
        color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      };
    }
    if (raw.includes('asist') || raw.includes('ausenc') || item.fileType === 'attendance') {
      return {
        title: 'Reporte de Ausentismo / Incidencias',
        badge: 'Ausentismo',
        color: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    }
    return {
      title: 'Catálogo Maestro de Personal y Líderes (Base TE)',
      badge: 'Base TE',
      color: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-md transition-all ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <i
              className={`bi ${
                toastMessage.type === 'success'
                  ? 'bi-check-circle-fill text-emerald-600'
                  : 'bi-exclamation-triangle-fill text-rose-600'
              } text-base`}
            ></i>
            <span>{toastMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-1 hover:opacity-75 cursor-pointer text-slate-500"
            title="Cerrar aviso"
          >
            <i className="bi bi-x-lg"></i>
          </button>
        </div>
      )}

      {/* Header del Monitor de Fuentes */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center">
              <i className="bi bi-cloud-check text-xl"></i>
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900 leading-tight">
                Fuentes e Historial de Sincronización
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Monitor centralizado de fuentes conectadas en Google Sheets y bitácora de sincronización en modo solo lectura.
              </p>
            </div>
          </div>
        </div>

        {/* Acciones principales */}
        <div className="flex items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={onRefreshData}
            title="Recargar datos del almacenamiento local"
            className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
          >
            <i className="bi bi-arrow-clockwise text-slate-500"></i>
            <span>Refrescar Vista</span>
          </button>

          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncingActive}
            title="Sincronizar inmediatamente todos los orígenes remotos desde Google Sheets"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-bold flex items-center gap-2 shadow-sm hover:shadow-md transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed"
          >
            <i
              className={`bi ${
                syncingActive ? 'bi-arrow-repeat animate-spin text-white' : 'bi-cloud-arrow-down text-white'
              } text-base`}
            ></i>
            <span>{syncingActive ? 'Sincronizando Fuentes...' : 'Sincronizar Datos Ahora'}</span>
          </button>
        </div>
      </div>

      {/* Panel Informativo: Modo Solo Lectura / Integridad de Datos */}
      <div className="bg-slate-900 text-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xl border border-emerald-500/30 shrink-0">
            <i className="bi bi-shield-lock-fill"></i>
          </div>
          <div>
            <div className="font-bold text-white text-sm flex items-center gap-2">
              <span>Canal de Datos Automatizado (Solo Lectura)</span>
              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-extrabold">
                Protegido
              </span>
            </div>
            <div className="text-slate-400 text-xs mt-0.5">
              La carga manual de archivos locales está deshabilitada. Los datos provienen estrictamente de las fuentes oficiales de Google Sheets.
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs shrink-0 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-5">
          <div>
            <span className="text-slate-400 block text-[11px]">Última Sincronización Global</span>
            <span className="font-semibold text-slate-100">
              {formatSyncTimestampDisplay(lastSyncTimestamp)}
            </span>
          </div>
        </div>
      </div>

      {/* Panel de Fuentes Conectadas (Solo Visualización + Sincronización) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <i className="bi bi-diagram-2 text-blue-600"></i>
            <span>Fuentes Conectadas en la Nube (Google Sheets)</span>
          </h3>
          <span className="text-xs font-medium text-slate-500">3 de 3 conectores operativos</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {connectedSources.map((source) => (
            <div
              key={source.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow relative overflow-hidden"
            >
              {/* Barra indicadora superior */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-600"></div>

              <div>
                {/* Header de la tarjeta */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg border ${source.iconBg}`}
                  >
                    <i className={`bi ${source.icon}`}></i>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    {source.status}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 leading-snug">
                  {source.name}
                </h4>
                <div className="mt-1">
                  <span
                    className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded border ${source.badgeColor}`}
                  >
                    {source.format}
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 mt-2.5 leading-relaxed">
                  {source.description}
                </p>

                {/* Métricas clave */}
                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Registros cargados:</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {source.count.toLocaleString('es-MX')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Rango / Cobertura:</span>
                    <span className="font-semibold text-slate-800 text-right text-[11px] max-w-[170px] truncate" title={source.dateRange}>
                      {source.dateRange}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Detalle adicional:</span>
                    <span className="text-slate-700 font-medium text-[11px]">
                      {source.extraDetail}
                    </span>
                  </div>
                </div>
              </div>

              {/* Pie de tarjeta con última sincronización */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <i className="bi bi-clock-history text-slate-400"></i>
                  <span>Última sinc.:</span>
                </span>
                <span className="font-medium text-slate-700">
                  {formatSyncTimestampDisplay(source.lastSync)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabla de Historial de Sincronizaciones (Solo Lectura) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Historial de Sincronizaciones (Bitácora de Solo Lectura)
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700">
                {sortedHistory.length} evento(s)
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Registro auditado e inmutable de los lotes y orígenes procesados en la aplicación.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
              <i className="bi bi-check-circle-fill text-emerald-600"></i>
              Modo seguro de consulta
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Fecha y Hora</th>
                <th className="px-4 py-3">Fuente Sincronizada</th>
                <th className="px-4 py-3">Periodo Cubierto</th>
                <th className="px-4 py-3 text-center">Registros Procesados</th>
                <th className="px-4 py-3 text-center">Nuevos / Activos</th>
                <th className="px-4 py-3 text-center">Actualizados</th>
                <th className="px-4 py-3 text-center">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedHistory.length > 0 ? (
                sortedHistory.map((item) => {
                  const sourceInfo = getSourceDisplayName(item);
                  const isCompleted = item.status === 'COMPLETADO' || item.status === 'CON_ADVERTENCIAS';

                  return (
                    <tr key={item.id || item.batchId} className="hover:bg-slate-50/70 transition-colors">
                      {/* Fecha y hora */}
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        <div className="font-semibold text-slate-900">
                          {new Date(item.importedAt).toLocaleDateString('es-MX', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(item.importedAt).toLocaleTimeString('es-MX', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </div>
                      </td>

                      {/* Fuente sincronizada */}
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 leading-tight">
                          {sourceInfo.title}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${sourceInfo.color}`}
                          >
                            {sourceInfo.badge}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {item.batchId}
                          </span>
                        </div>
                      </td>

                      {/* Periodo cubierto */}
                      <td className="px-4 py-3 text-slate-700 font-medium">
                        {item.dateRangeCovered || 'Periodo continuo'}
                      </td>

                      {/* Registros procesados */}
                      <td className="px-4 py-3 text-center font-bold text-slate-900 text-sm">
                        {(item.totalRows || (item.newRecords + item.updatedRecords + item.ignoredRecords)).toLocaleString('es-MX')}
                      </td>

                      {/* Nuevos / Activos */}
                      <td className="px-4 py-3 text-center font-semibold text-emerald-600">
                        {item.newRecords.toLocaleString('es-MX')}
                      </td>

                      {/* Actualizados */}
                      <td className="px-4 py-3 text-center font-semibold text-blue-600">
                        {item.updatedRecords.toLocaleString('es-MX')}
                      </td>

                      {/* Estado */}
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                            isCompleted
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <i
                            className={`bi ${
                              isCompleted ? 'bi-check-circle-fill text-emerald-500' : 'bi-x-circle-fill text-rose-500'
                            }`}
                          ></i>
                          <span>{isCompleted ? 'Exitoso' : 'Fallido'}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto text-xl">
                        <i className="bi bi-cloud-arrow-down"></i>
                      </div>
                      <p className="font-medium text-slate-600">Sin historial de sincronizaciones aún</p>
                      <p className="text-xs text-slate-400">
                        Presiona el botón &quot;Sincronizar Datos Ahora&quot; para consultar las hojas de cálculo en Google Sheets.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
